import { Info } from "lucide-react";
import Image from "next/image";

export interface FeaturedImageProps {
  readonly url: string;
  readonly title: string;
  readonly width?: number;
  readonly height?: number;
}

export function FeaturedImage({
  url,
  title,
  width = 800,
  height = 450,
}: FeaturedImageProps) {
  return (
    <figure className="relative">
      <Image
        src={url}
        alt={title}
        width={width}
        height={height}
        className="aspect-video rounded-lg bg-muted object-cover"
        priority
      />
      <figcaption className="mt-2 flex items-center gap-x-2 text-sm leading-6 text-muted-foreground">
        <Info
          aria-hidden="true"
          className="mt-0.5 h-5 w-5 flex-none text-muted-foreground/70"
        />
        <span>{title}</span>
      </figcaption>
    </figure>
  );
}
