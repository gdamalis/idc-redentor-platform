// @vitest-environment node
/**
 * PARITY TEST (ICR-243).
 *
 * `apps/web/src/utils/predica/{helpers,featuredCard}.ts` are the canonical
 * TypeScript modules consuming `@idcr/ui` brand tokens; `.claude/scripts/predica/
 * build-predica-{pdf,featured}.mjs` are their standalone Node ESM runtime twins.
 *
 * This test executes both `.mjs` twins under real Node ESM and asserts exact
 * output parity with the TS modules so brand tokens and font stacks never drift.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import {
  BRAND_COLORS,
  BRAND_DARK_COLORS,
  BRAND_FONTS,
  hexToRgba,
} from "@idcr/ui";
import {
  buildPdfHtml,
  type SermonCommon,
  type SermonLocaleData,
} from "@src/utils/predica/helpers";
import {
  buildFeaturedCardHtml,
  composeImageBrief,
  type FeaturedCardData,
} from "@src/utils/predica/featuredCard";

const HERE = path.dirname(fileURLToPath(import.meta.url));
// apps/web/src/utils/predica -> repo root is five levels up.
const REPO_ROOT = path.resolve(HERE, "../../../../..");
const PDF_TWIN_URL = pathToFileURL(
  path.join(REPO_ROOT, ".claude/scripts/predica/build-predica-pdf.mjs"),
).href;
const FEATURED_TWIN_URL = pathToFileURL(
  path.join(REPO_ROOT, ".claude/scripts/predica/build-predica-featured.mjs"),
).href;
const SEGMENT_TWIN_URL = pathToFileURL(
  path.join(REPO_ROOT, ".claude/scripts/predica/build-predica-segment-pdf.mjs"),
).href;

interface ParityOutput {
  pdfEs: string;
  pdfEn: string;
  brief: string;
  cardEs: string;
  cardEn: string;
  segmentEs: string;
  segmentEn: string;
}

const COMMON_FIXTURE: SermonCommon = {
  slug: "parity-sermon",
  sermonDate: "2026-06-07",
  preacher: "Jonathan Hanegan",
  serviceLabel: { "es-AR": "Culto dominical", "en-US": "Sunday service" },
  scriptureReferences: [
    {
      chapter: "2",
      fromVerse: "11",
      toVerse: "14",
      "es-AR": {
        book: "Efesios",
        verseContent: "Porque él es nuestra paz.",
        bibleVersion: "NVI",
      },
      "en-US": {
        book: "Ephesians",
        verseContent: "For he himself is our peace.",
        bibleVersion: "NIV",
      },
    },
  ],
  logoDataUri: "data:image/png;base64,LOGO",
};

const ES_DATA: SermonLocaleData = {
  title: "El amor que derriba muros",
  content: [
    { type: "h2", text: "La paz de Cristo" },
    { type: "p", text: "Dios reconcilia a toda la humanidad." },
    {
      type: "blockquote",
      text: "«Porque él es nuestra paz» — Efesios 2:14 (NVI)",
    },
  ],
};

const EN_DATA: SermonLocaleData = {
  title: "The love that breaks down walls",
  content: [
    { type: "h2", text: "The peace of Christ" },
    { type: "p", text: "God reconciles all of humanity." },
  ],
};

const BRIEF_INPUT = {
  title: "El amor que derriba muros",
  thesis: "Cristo es nuestra paz",
  scripture: "Efesios 2:14",
};

const CARD_FIXTURE: FeaturedCardData = {
  title: "El amor que derriba muros",
  sermonDate: "2026-06-07",
  preacher: "Jonathan Hanegan",
  scripture: "Efesios 2:14",
  logoDataUri: "data:image/png;base64,LOGO",
};

const SEGMENT_PART_FIXTURE = {
  order: 1,
  preacher: "Jonathan Hanegan",
  locales: {
    "es-AR": {
      miniTitle: "La paz que une",
      lead: "Un llamado a la unidad en Cristo.",
      keyScripture: "«Porque él es nuestra paz» — Efesios 2:14 (NVI)",
      bodyBlocks: [
        { type: "h3", text: "Un solo cuerpo" },
        { type: "p", text: "Dios derriba todo muro de separación." },
      ],
    },
    "en-US": {
      miniTitle: "The peace that unites",
      lead: "A call to unity in Christ.",
      keyScripture: '"For he himself is our peace" — Ephesians 2:14 (NIV)',
      bodyBlocks: [
        { type: "h3", text: "One body" },
        { type: "p", text: "God tears down every dividing wall." },
      ],
    },
  },
};

const SEGMENT_COMMON_FIXTURE = {
  sermonDate: "2026-06-07",
  serviceLabel: { "es-AR": "Culto dominical", "en-US": "Sunday service" },
  totalParts: 4,
  logoDataUri: "data:image/png;base64,LOGO",
};

function runTwins(): ParityOutput {
  const script = `
    import { readFileSync } from "node:fs";
    import { buildPdfHtml } from ${JSON.stringify(PDF_TWIN_URL)};
    import { composeImageBrief, buildFeaturedCardHtml } from ${JSON.stringify(FEATURED_TWIN_URL)};
    import { buildSegmentHtml } from ${JSON.stringify(SEGMENT_TWIN_URL)};

    const payload = JSON.parse(readFileSync(0, "utf8"));
    const out = {
      pdfEs: buildPdfHtml(payload.esData, payload.common, "es-AR"),
      pdfEn: buildPdfHtml(payload.enData, payload.common, "en-US"),
      brief: composeImageBrief(payload.briefInput),
      cardEs: buildFeaturedCardHtml(payload.cardData, "es-AR"),
      cardEn: buildFeaturedCardHtml(payload.cardData, "en-US"),
      segmentEs: buildSegmentHtml(payload.segmentPart, payload.segmentCommon, "es-AR"),
      segmentEn: buildSegmentHtml(payload.segmentPart, payload.segmentCommon, "en-US"),
    };
    process.stdout.write(JSON.stringify(out));
  `;

  const res = spawnSync("node", ["--input-type=module", "-e", script], {
    cwd: REPO_ROOT,
    input: JSON.stringify({
      common: COMMON_FIXTURE,
      esData: ES_DATA,
      enData: EN_DATA,
      briefInput: BRIEF_INPUT,
      cardData: CARD_FIXTURE,
      segmentPart: SEGMENT_PART_FIXTURE,
      segmentCommon: SEGMENT_COMMON_FIXTURE,
    }),
    encoding: "utf8",
  });

  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`Node twin exited ${res.status}: ${res.stderr}`);
  }
  return JSON.parse(res.stdout) as ParityOutput;
}

describe("predica .mjs runtime twins match TS modules and @idcr/ui brand tokens", () => {
  const twins = runTwins();

  it("build-predica-pdf.mjs matches helpers.ts exactly in both locales", () => {
    const expectedEs = buildPdfHtml(ES_DATA, COMMON_FIXTURE, "es-AR");
    const expectedEn = buildPdfHtml(EN_DATA, COMMON_FIXTURE, "en-US");

    expect(twins.pdfEs).toBe(expectedEs);
    expect(twins.pdfEn).toBe(expectedEn);
    expect(twins.pdfEs).toContain(BRAND_COLORS.primary);
    expect(twins.pdfEs).toContain(BRAND_COLORS.secondary);
    expect(twins.pdfEs).toContain(BRAND_FONTS.sans);
    expect(twins.pdfEs).toContain(BRAND_FONTS.serif);
    expect(twins.pdfEs).not.toContain("#0070B3");
    expect(twins.pdfEs).not.toContain("#EBE2D6");
    expect(twins.pdfEs).not.toContain("#647488");
  });

  it("build-predica-featured.mjs matches featuredCard.ts exactly for brief and card HTML", () => {
    const expectedBrief = composeImageBrief(BRIEF_INPUT);
    const expectedCardEs = buildFeaturedCardHtml(CARD_FIXTURE, "es-AR");
    const expectedCardEn = buildFeaturedCardHtml(CARD_FIXTURE, "en-US");

    expect(twins.brief).toBe(expectedBrief);
    expect(twins.cardEs).toBe(expectedCardEs);
    expect(twins.cardEn).toBe(expectedCardEn);
    expect(twins.cardEs).toContain(BRAND_COLORS.primary);
    expect(twins.cardEs).toContain(BRAND_COLORS.secondary);
    expect(twins.cardEs).toContain(BRAND_DARK_COLORS.card);
    expect(twins.cardEs).toContain(hexToRgba(BRAND_COLORS.primary, 0.55));
    expect(twins.cardEs).toContain(hexToRgba(BRAND_COLORS.foreground, 0.35));
    expect(twins.cardEs).toContain(hexToRgba(BRAND_COLORS.card, 0.92));
    expect(twins.cardEs).toContain(BRAND_FONTS.sans);
    expect(twins.cardEs).toContain(BRAND_FONTS.serif);
    expect(twins.cardEs).not.toContain("#0A2A44");
    expect(twins.cardEs).not.toContain("rgba(0, 0, 0");
    expect(twins.cardEs).not.toContain("#0070B3");
    expect(twins.cardEs).not.toContain("rgba(0, 112, 179");
    expect(twins.cardEs).not.toContain("#EBE2D6");
  });

  it("build-predica-segment-pdf.mjs derives all colors and fonts from @idcr/ui brand tokens", () => {
    for (const html of [twins.segmentEs, twins.segmentEn]) {
      expect(html).toContain(BRAND_COLORS.primary);
      expect(html).toContain(BRAND_COLORS.secondary);
      expect(html).toContain(BRAND_COLORS.foreground);
      expect(html).toContain(BRAND_COLORS.card);
      expect(html).toContain(BRAND_COLORS.mutedForeground);
      expect(html).toContain(BRAND_COLORS.border);
      expect(html).toContain(BRAND_COLORS.terracotta);
      expect(html).toContain(hexToRgba(BRAND_COLORS.secondary, 0.35));
      expect(html).toContain(BRAND_FONTS.sans);
      expect(html).toContain(BRAND_FONTS.serif);
      expect(html).not.toContain("#0070B3");
      expect(html).not.toContain("#EBE2D6");
      expect(html).not.toContain("#647488");
      expect(html).not.toContain("#FBF7F2");
      expect(html).not.toContain("#fff");
      expect(html).not.toContain("'Outfit',Arial");
      expect(html).not.toContain("'Playfair Display',Georgia,serif");
    }
    expect(twins.segmentEs).toContain("Parte 1 de 4");
    expect(twins.segmentEn).toContain("Part 1 of 4");
  });
});
