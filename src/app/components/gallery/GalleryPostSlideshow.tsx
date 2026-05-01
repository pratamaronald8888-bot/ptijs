import { useEffect, useState } from "react";
import { Image as ImageIcon } from "lucide-react";
import { getAssetUrl } from "../../../services/api";
import type { GalleryMediaItem } from "../../lib/gallery-posts";

interface GalleryPostSlideshowProps {
  images: GalleryMediaItem[];
  title: string;
  className?: string;
  imageClassName?: string;
  showDots?: boolean;
  dotsInteractive?: boolean;
  intervalMs?: number;
}

export default function GalleryPostSlideshow({
  images,
  title,
  className = "",
  imageClassName = "",
  showDots = true,
  dotsInteractive = true,
  intervalMs = 2800,
}: GalleryPostSlideshowProps) {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);
  }, [images]);

  useEffect(() => {
    if (images.length <= 1) {
      return undefined;
    }

    const interval = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % images.length);
    }, intervalMs);

    return () => window.clearInterval(interval);
  }, [images.length, intervalMs]);

  if (!images.length || !images[activeIndex]?.file_url) {
    return (
      <div className={`flex items-center justify-center bg-[#F6F4EC] text-gray-400 ${className}`}>
        <ImageIcon size={42} />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden ${className}`}>
      {images.map((image, index) => (
        <div
          key={image.id}
          className={`absolute inset-0 transition-opacity duration-700 ${
            index === activeIndex ? "opacity-100" : "opacity-0"
          }`}
        >
          <img
            src={getAssetUrl(image.file_url)}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full scale-105 object-cover blur-2xl opacity-30"
          />
          <img
            src={getAssetUrl(image.file_url)}
            alt={`${title} ${index + 1}`}
            className={`absolute inset-0 h-full w-full object-contain transition-transform duration-700 ${imageClassName}`}
          />
        </div>
      ))}

      {showDots && images.length > 1 ? (
        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-black/25 px-3 py-1.5 backdrop-blur-sm">
          {images.map((image, index) => (
            <button
              key={image.id}
              type="button"
              onClick={(event) => {
                if (!dotsInteractive) {
                  event.preventDefault();
                  return;
                }

                event.stopPropagation();
                setActiveIndex(index);
              }}
              className={`h-2 w-2 rounded-full transition-all ${
                index === activeIndex ? "bg-white" : "bg-white/45 hover:bg-white/70"
              }`}
              aria-label={`Lihat foto ${index + 1}`}
              disabled={!dotsInteractive}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
