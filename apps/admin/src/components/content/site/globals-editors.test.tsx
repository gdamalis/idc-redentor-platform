import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import type {
  ContactFormFields,
  FooterFields,
  LocationFields,
  NavigationMenuFields,
  SingleEmailFormFields,
} from "@idcr/content";
import { loadMessages } from "@src/i18n/load-messages";

const { mockSaveDraftAction, mockDiscardChangesAction } = vi.hoisted(() => ({
  mockSaveDraftAction: vi.fn(),
  mockDiscardChangesAction: vi.fn(),
}));

vi.mock("@src/app/[locale]/(app)/content/actions", () => ({
  createContentAction: vi.fn(),
  saveDraftAction: mockSaveDraftAction,
  preparePublishAction: vi.fn(),
  confirmPublishAction: vi.fn(),
  discardChangesAction: mockDiscardChangesAction,
  unpublishContentAction: vi.fn(),
  deleteContentAction: vi.fn(),
  retryRevalidationAction: vi.fn(),
  checkContentUsagesAction: vi.fn(),
  searchBibleVersesAction: vi.fn().mockResolvedValue({ ok: true, items: [] }),
  createOrReuseBibleVerseAction: vi.fn(),
}));

vi.mock("@src/app/[locale]/(app)/content/media/actions", () => ({
  getMediaByIdsAction: vi.fn().mockResolvedValue({ ok: true, items: [] }),
  listMediaAction: vi.fn().mockResolvedValue({ ok: true, items: [], total: 0 }),
}));

vi.mock("@src/i18n/routing", () => ({
  Link: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import { NavigationMenuEditor } from "./navigation-menu-editor";
import { FooterEditor } from "./footer-editor";
import { LocationEditor } from "./location-editor";
import { SingleEmailFormEditor } from "./single-email-form-editor";
import { ContactFormEditor } from "./contact-form-editor";

const esMessages = loadMessages("es-AR");
const fullPerms = {
  canWrite: true,
  canPublish: true,
  canPublishProtected: true,
};

function makeDoc<T>(id: string, draft: T) {
  return {
    _id: id,
    draft,
    published: draft,
    revision: 1,
    createdAt: "2026-11-20T00:00:00.000Z",
    updatedAt: "2026-11-21T00:00:00.000Z",
    updatedBy: "u1",
  };
}

describe("Globals editors (menu, footer, location, subscribe, contact)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("NavigationMenuEditor renders ordered items with closed SITE_PAGES select", async () => {
    const user = userEvent.setup();
    const initial: NavigationMenuFields = {
      kind: "navigationMenu",
      machineName: "main-menu",
      menuItems: [
        { groupName: { "es-AR": "Comunidad" }, groupLink: "community" },
      ],
    };

    render(
      <NextIntlClientProvider locale="es-AR" messages={esMessages}>
        <NavigationMenuEditor
          initialDoc={makeDoc("g-menu", initial)}
          initialStatus="published"
          initialValues={initial}
          backHref="/content"
          backLabel="Contenido"
          friendlyTitle="Menú principal"
          machineName="main-menu"
          appearsOn={["Inicio"]}
          permissions={fullPerms}
          isTrialMode={false}
          isPublishEmailsEnabled={false}
        />
      </NextIntlClientProvider>,
    );

    expect(screen.getByDisplayValue("Comunidad")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Agregar enlace/i }));
    expect(screen.getAllByRole("combobox")).toHaveLength(2);
  });

  it("FooterEditor offers only facebook/instagram/youtube platforms, trims social URL on save, and shows SharedLocationCard", async () => {
    const user = userEvent.setup();
    const initial: FooterFields = {
      kind: "footer",
      machineName: "footer",
      logo: "67a000000000000000000003",
      shortDescription: { "es-AR": "Iglesia de Cristo Redentor" },
      socialLinks: [
        { platform: "instagram", url: "https://instagram.com/idcredentor" },
      ],
    };

    mockSaveDraftAction.mockResolvedValue({
      ok: true,
      doc: makeDoc("g-footer", initial),
      status: "changed",
      changedFields: ["socialLinks"],
      noOp: false,
    });

    render(
      <NextIntlClientProvider locale="es-AR" messages={esMessages}>
        <FooterEditor
          initialDoc={makeDoc("g-footer", initial)}
          initialStatus="published"
          initialValues={initial}
          initialMediaById={{}}
          sharedLocation={{
            addressLine1: "Perón 4385",
            city: "Buenos Aires",
            country: "Argentina",
          }}
          backHref="/content"
          backLabel="Contenido"
          friendlyTitle="Pie de página"
          machineName="footer"
          appearsOn={["Inicio"]}
          permissions={fullPerms}
          canManageMedia
          isTrialMode={false}
          isPublishEmailsEnabled={false}
        />
      </NextIntlClientProvider>,
    );

    const platformTrigger = screen.getByLabelText(/Plataforma/i);
    await user.click(platformTrigger);
    const optionLabels = screen
      .getAllByRole("option")
      .map((opt) => opt.textContent);
    expect(optionLabels).toEqual(["Facebook", "Instagram", "YouTube"]);
    await user.keyboard("{Escape}");
    expect(screen.getByTestId("shared-location-card")).toHaveTextContent(
      "Perón 4385",
    );

    const urlInput = screen.getByLabelText(/Dirección \(URL\)/i);
    await user.clear(urlInput);
    await user.type(urlInput, "  https://instagram.com/idcr  ");
    await user.click(screen.getByRole("button", { name: "Guardar borrador" }));

    await waitFor(() => expect(mockSaveDraftAction).toHaveBeenCalledTimes(1));
    expect(mockSaveDraftAction.mock.calls[0]?.[0].patch.socialLinks).toEqual([
      { platform: "instagram", url: "https://instagram.com/idcr" },
    ]);
  });

  it("LocationEditor hides LocaleTabs, rejects non-numeric coordinates instead of unsetting, and shows shared address notice (C2.1)", async () => {
    const user = userEvent.setup();
    const initial: LocationFields = {
      kind: "location",
      machineName: "location",
      addressLine1: "Perón 4385",
      city: "Buenos Aires",
      country: "Argentina",
      lat: -34.6058,
      lon: -58.4287,
    };

    mockSaveDraftAction.mockResolvedValue({
      ok: false,
      reason: "invalid",
      fieldErrors: { lat: ["Expected number"] },
    });
    mockDiscardChangesAction.mockResolvedValue({
      ok: true,
      doc: {
        ...makeDoc("g-loc", initial),
        revision: 2,
      },
      status: "published",
    });

    render(
      <NextIntlClientProvider locale="es-AR" messages={esMessages}>
        <LocationEditor
          initialDoc={makeDoc("g-loc", initial)}
          initialStatus="changed"
          initialValues={initial}
          backHref="/content"
          backLabel="Contenido"
          friendlyTitle="Dirección y mapa"
          machineName="location"
          appearsOn={["Inicio"]}
          permissions={fullPerms}
          isTrialMode={false}
          isPublishEmailsEnabled={false}
        />
      </NextIntlClientProvider>,
    );

    // Non-localized: LocaleTabs MUST be absent
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(
      screen.getByText(/tanto en el pie de página como en la sección/i),
    ).toBeInTheDocument();

    // Non-numeric text submits NaN (not undefined) so server Zod returns errors.lat
    const latInput = screen.getByLabelText(/Latitud/i);
    await user.clear(latInput);
    await user.type(latInput, "abc");
    await user.click(screen.getByRole("button", { name: "Guardar borrador" }));

    await waitFor(() => expect(mockSaveDraftAction).toHaveBeenCalledTimes(1));
    expect(Number.isNaN(mockSaveDraftAction.mock.calls[0]?.[0].patch.lat)).toBe(
      true,
    );
    await waitFor(() =>
      expect(
        screen.getAllByText(/La latitud debe ser un número entre -90 y 90/i)
          .length,
      ).toBeGreaterThan(0),
    );

    // External reset via "Descartar cambios" resyncs latDraft back to published value (-34.6058)
    await user.click(screen.getByRole("button", { name: /Más acciones/i }));
    await user.click(
      screen.getByRole("menuitem", { name: /Descartar cambios/i }),
    );
    await user.click(screen.getByRole("button", { name: "Descartar cambios" }));
    await waitFor(() => expect(latInput).toHaveValue("-34.6058"));
  });

  it("SingleEmailFormEditor binds all 5 localized fields", () => {
    const initial: SingleEmailFormFields = {
      kind: "singleEmailForm",
      machineName: "single-email-subscribe",
      title: { "es-AR": "Suscribite" },
      shortDescription: { "es-AR": "Recibí novedades" },
      ctaText: { "es-AR": "Suscribirme" },
      inputPlaceholder: { "es-AR": "tu@correo.com" },
      successMessage: { "es-AR": "¡Gracias!" },
    };

    render(
      <NextIntlClientProvider locale="es-AR" messages={esMessages}>
        <SingleEmailFormEditor
          initialDoc={makeDoc("g-sub", initial)}
          initialStatus="published"
          initialValues={initial}
          backHref="/content"
          backLabel="Contenido"
          friendlyTitle="Suscripción por correo"
          machineName="single-email-subscribe"
          appearsOn={["Inicio"]}
          permissions={fullPerms}
          isTrialMode={false}
          isPublishEmailsEnabled={false}
        />
      </NextIntlClientProvider>,
    );

    expect(screen.getByDisplayValue("Suscribite")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Recibí novedades")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Suscribirme")).toBeInTheDocument();
    expect(screen.getByDisplayValue("tu@correo.com")).toBeInTheDocument();
    expect(screen.getByDisplayValue("¡Gracias!")).toBeInTheDocument();
  });

  it("ContactFormEditor locks field structure (no add/remove/reorder) while allowing label, placeholder, dropdown options, verse, and inlineLink agreementNote (AC3)", async () => {
    const user = userEvent.setup();
    const initial: ContactFormFields = {
      kind: "contactForm",
      machineName: "contact-form",
      title: { "es-AR": "Contacto" },
      description: { "es-AR": "Escribinos" },
      ctaText: { "es-AR": "Enviar" },
      bibleVerseId: "v1",
      agreementNote: {
        "es-AR": {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Política" }],
            },
          ],
        },
      },
      fields: [
        {
          inputId: "name",
          type: "Short text",
          required: true,
          name: { "es-AR": "Nombre" },
          placeholder: { "es-AR": "Tu nombre" },
        },
        {
          inputId: "subject",
          type: "Dropdown",
          required: true,
          name: { "es-AR": "Asunto" },
          values: { "es-AR": ["Información", "Oración"] },
        },
      ],
    };

    mockSaveDraftAction.mockResolvedValue({
      ok: true,
      doc: makeDoc("g-contact", initial),
      status: "changed",
      changedFields: ["fields"],
      noOp: false,
    });

    render(
      <NextIntlClientProvider locale="es-AR" messages={esMessages}>
        <ContactFormEditor
          initialDoc={makeDoc("g-contact", initial)}
          initialStatus="published"
          initialValues={initial}
          initialMediaById={{}}
          initialVersesById={{
            v1: {
              id: "v1",
              status: "published",
              revision: 1,
              fields: {
                book: { "es-AR": "Salmos", "en-US": "Psalms" },
                chapter: 23,
                fromVerse: 1,
                version: { "es-AR": "RVR1960", "en-US": "NIV" },
              },
            },
          }}
          backHref="/content"
          backLabel="Contenido"
          friendlyTitle="Formulario de contacto"
          machineName="contact-form"
          appearsOn={["Conocenos"]}
          permissions={fullPerms}
          canManageMedia
          isTrialMode={false}
          isPublishEmailsEnabled={false}
        />
      </NextIntlClientProvider>,
    );

    // Verse displays stored version verbatim
    expect(screen.getByText("Salmos 23:1 · RVR1960")).toBeInTheDocument();

    // agreementNote uses inlineLink profile: Bold/Italic/Link present, Heading/List absent (kills M16)
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Enlace" }),
      ).toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: "Negrita" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Lista con viñetas" }),
    ).toBeNull();
    expect(screen.queryByLabelText("Estilo de párrafo")).toBeNull();

    // Locked fields section shows both fields, read-only inputIds, and NO add/remove field controls
    const lockedBox = screen.getByTestId("contact-form-locked-fields");
    const nameFieldCard = within(lockedBox).getByTestId("contact-field-name");
    expect(within(nameFieldCard).getByText("name")).toBeInTheDocument();
    expect(within(nameFieldCard).getByText("Texto corto")).toBeInTheDocument();
    expect(within(nameFieldCard).getByText("Obligatorio")).toBeInTheDocument();
    expect(
      within(nameFieldCard).queryByRole("button", {
        name: /Quitar|Subir|Bajar/i,
      }),
    ).toBeNull();

    // Dropdown field allows editing/adding options
    const subjectCard = within(lockedBox).getByTestId("contact-field-subject");
    expect(
      within(subjectCard).getByDisplayValue("Información"),
    ).toBeInTheDocument();
    expect(
      within(subjectCard).getByDisplayValue("Oración"),
    ).toBeInTheDocument();

    // Edit label on `name` field AND add a blank en-US dropdown option; verify blank en-US is stripped (C1)
    const labelInput = within(nameFieldCard).getByLabelText(/Etiqueta/i);
    await user.clear(labelInput);
    await user.type(labelInput, "Nombre completo");
    await user.click(screen.getByRole("tab", { name: /English/i }));
    await user.click(
      within(subjectCard).getByRole("button", { name: /Agregar opción/i }),
    );
    await user.click(screen.getByRole("button", { name: "Guardar borrador" }));

    await waitFor(() => expect(mockSaveDraftAction).toHaveBeenCalledTimes(1));
    const patchedFields = mockSaveDraftAction.mock.calls[0]?.[0].patch.fields;
    expect(patchedFields).toHaveLength(2);
    expect(patchedFields[0]).toMatchObject({
      inputId: "name",
      type: "Short text",
      required: true,
      name: { "es-AR": "Nombre completo" },
    });
    expect(patchedFields[1]).toMatchObject({
      inputId: "subject",
      type: "Dropdown",
      required: true,
      values: { "es-AR": ["Información", "Oración"] },
    });
    expect(patchedFields[1].values["en-US"]).toBeUndefined();
  });
});
