import { BRAND_COLORS, BRAND_FONTS, ELEVATIONS, LOGO } from "@idcr/ui";
import { Typography } from "@idcr/ui";
import type { Elevation } from "@idcr/ui";
import Image from "next/image";
import { Group } from "../frame";

const ELEVATION_CLASS = {
  card: "shadow-card",
  raised: "shadow-raised",
  overlay: "shadow-overlay",
} as const satisfies Record<Elevation, string>;

const TYPOGRAPHY_SAMPLES = [
  ["display", "p"],
  ["h1", "p"],
  ["h2", "p"],
  ["h3", "p"],
  ["h4", "p"],
  ["h5", "p"],
  ["h6", "p"],
  ["body", "p"],
  ["body1", "p"],
  ["body2", "p"],
  ["caption", "p"],
  ["small", "p"],
  ["overline", "p"],
  ["blockquote", "blockquote"],
] as const;

export function Foundations() {
  return (
    <>
      <Group label="Logo">
        {Object.entries(LOGO).map(([key, src]) => (
          <figure key={key} className="flex flex-col items-center gap-1">
            <Image
              src={src}
              width={96}
              height={96}
              alt={`Church logo, ${key} variant`}
              className="size-24 rounded-md border border-border object-contain"
            />
            <figcaption className="text-xs text-muted-foreground">
              {key}
            </figcaption>
          </figure>
        ))}
      </Group>
      <Group label="Brand colours">
        {Object.entries(BRAND_COLORS).map(([key, hex]) => (
          <div key={key} className="flex w-28 flex-col gap-1">
            <div
              className="h-12 rounded-md border border-border"
              style={{ backgroundColor: hex }}
              aria-hidden="true"
            />
            <span className="text-xs font-medium">{key}</span>
            <span className="text-xs text-muted-foreground">{hex}</span>
          </div>
        ))}
      </Group>
      <Group label="Brand fonts">
        {Object.entries(BRAND_FONTS).map(([key, stack]) => (
          <div
            key={key}
            className="w-64 rounded-md border border-border p-3"
            style={{ fontFamily: stack }}
          >
            <p className="text-lg">Redentor, {key}</p>
            <p className="text-xs text-muted-foreground">
              The quick brown fox jumps over the lazy dog
            </p>
          </div>
        ))}
      </Group>
      <Group label="Elevations">
        {ELEVATIONS.map((elevation) => (
          <div
            key={elevation}
            className={`flex h-20 w-40 items-center justify-center rounded-md border border-border bg-card text-sm ${ELEVATION_CLASS[elevation]}`}
          >
            {elevation}
          </div>
        ))}
      </Group>
    </>
  );
}

export function TypographySection() {
  return (
    <div className="flex flex-col gap-3">
      {TYPOGRAPHY_SAMPLES.map(([variant, component]) => (
        <div key={variant} className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">{variant}</span>
          <Typography component={component} variant={variant}>
            Iglesia de Cristo Redentor
          </Typography>
        </div>
      ))}
    </div>
  );
}
