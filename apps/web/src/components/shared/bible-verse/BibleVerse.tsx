import { cn, Typography } from "@idcr/ui";

interface BibleVerseProps {
  readonly book: string;
  readonly chapter: number | string;
  readonly fromVerse: number | string;
  readonly toVerse?: number | string | null;
  readonly verseContent: string;
  readonly className?: string;
}

export default function BibleVerse({
  book,
  chapter,
  fromVerse,
  toVerse,
  verseContent,
  className,
}: BibleVerseProps) {
  const fromStr = String(fromVerse);
  const toStr = toVerse != null ? String(toVerse).trim() : "";
  const verse =
    toStr !== "" && toStr !== fromStr ? `${fromStr}-${toStr}` : fromStr;

  return (
    <figure className={cn(className)}>
      <blockquote className="text-lg text-foreground">
        <Typography component="p" variant="body1">
          &quot;{verseContent}&quot;
        </Typography>
      </blockquote>
      <figcaption className="mt-2 flex gap-x-2 text-muted-foreground">
        —
        <cite className="text-base font-semibold text-foreground">
          {book} {chapter}:{verse}
        </cite>
      </figcaption>
    </figure>
  );
}
