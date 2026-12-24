"use client";

import { Container } from "@idcr/ui";
import Image from "next/image";

export interface PhotoGridProps {
  readonly images: Array<{
    readonly url: string;
    readonly title: string;
    readonly width?: number;
    readonly height?: number;
  }>;
  readonly caption?: string;
}

export const PhotoGrid = ({ images, caption }: PhotoGridProps) => {
  if (!images || images.length === 0) {
    return null;
  }

  // Ensure we have at least 4 images for the grid layout
  const gridImages = images.slice(0, 4);

  return (
    <section className="py-12">
      <Container>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 h-96 md:h-[500px] rounded-3xl overflow-hidden">
          {/* Large featured image - spans 2 columns and 2 rows */}
          {gridImages[0] && (
            <div className="col-span-2 row-span-2 relative group">
              <Image
                src={gridImages[0].url}
                alt={gridImages[0].title}
                fill
                className="object-cover transition-transform duration-(--duration-slowest) group-hover:scale-105"
                sizes="(max-width: 768px) 100vw, 50vw"
              />
              {caption && (
                /* ds-allow: media-overlay — dark gradient scrim for photo caption legibility */
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent flex items-end p-8">
                  {/* ds-allow: media-overlay — white caption text over dark-scrimmed photo */}
                  <p className="text-white font-serif text-2xl font-bold">
                    {caption}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Small top-right image - 1 column, 1 row */}
          {gridImages[1] && (
            <div className="col-span-1 row-span-1 relative group">
              <Image
                src={gridImages[1].url}
                alt={gridImages[1].title}
                fill
                className="object-cover transition-transform duration-(--duration-slowest) group-hover:scale-105"
                sizes="(max-width: 768px) 50vw, 25vw"
              />
            </div>
          )}

          {/* Tall right image - 1 column, 2 rows */}
          {gridImages[2] && (
            <div className="col-span-1 row-span-2 relative group">
              <Image
                src={gridImages[2].url}
                alt={gridImages[2].title}
                fill
                className="object-cover transition-transform duration-(--duration-slowest) group-hover:scale-105"
                sizes="(max-width: 768px) 50vw, 25vw"
              />
            </div>
          )}

          {/* Small bottom image - 1 column, 1 row */}
          {gridImages[3] && (
            <div className="col-span-1 row-span-1 relative group">
              <Image
                src={gridImages[3].url}
                alt={gridImages[3].title}
                fill
                className="object-cover transition-transform duration-(--duration-slowest) group-hover:scale-105"
                sizes="(max-width: 768px) 50vw, 25vw"
              />
            </div>
          )}
        </div>
      </Container>
    </section>
  );
};
