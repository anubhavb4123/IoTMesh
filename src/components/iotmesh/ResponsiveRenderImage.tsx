import { useState } from "react";
import { RenderAsset } from "./types";

interface ResponsiveRenderImageProps {
  asset: RenderAsset;
  sizes: string;
  className?: string;
  imgClassName?: string;
  eager?: boolean;
  filmGrain?: boolean;
}

const GRAIN_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/></filter><rect width="160" height="160" filter="url(#n)" opacity="0.55"/></svg>`
  );

/**
 * Renders responsive 800/1200/1600/2400 WebP architectural stills with a blur-up
 * placeholder, object-fit: cover, lazy loading, and subtle film-grain texture.
 */
export function ResponsiveRenderImage({
  asset,
  sizes,
  className = "",
  imgClassName = "",
  eager = false,
  filmGrain = true,
}: ResponsiveRenderImageProps) {
  const [loaded, setLoaded] = useState(false);

  return (
    <div className={`relative overflow-hidden bg-[#0a0d14] ${className}`}>
      {/* Blur-up placeholder */}
      <img
        src={asset.blurDataUrl}
        alt=""
        aria-hidden="true"
        className={`absolute inset-0 h-full w-full object-cover scale-105 blur-xl transition-opacity duration-700 ${
          loaded ? "opacity-0" : "opacity-100"
        }`}
      />

      {/* High-res responsive WebP */}
      <img
        src={asset.src}
        srcSet={asset.srcSet}
        sizes={sizes}
        alt={asset.alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        onLoad={() => setLoaded(true)}
        draggable={false}
        className={`relative h-full w-full object-cover transition-opacity duration-500 ${
          loaded ? "opacity-100" : "opacity-0"
        } ${imgClassName}`}
      />

      {/* Subtle architectural film-grain overlay */}
      {filmGrain && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06] mix-blend-overlay"
          style={{ backgroundImage: `url("${GRAIN_SVG}")` }}
        />
      )}
    </div>
  );
}
