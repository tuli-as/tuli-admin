"use client";

import { useState } from "react";
import Image from "next/image";
import { ShoppingBag } from "lucide-react";

interface ProductGalleryProps {
  images: string[];
  productName: string;
  /** The product's colour behind the pictures, upright (ShopLook.colours, Ryan 2026-11-26) */
  background?: string;
}

export default function ProductGallery({
  images,
  productName,
  background,
}: ProductGalleryProps) {
  const [selectedImage, setSelectedImage] = useState(0);

  if (images.length === 0) {
    return (
      <div className="aspect-square bg-white rounded-2xl border flex items-center justify-center">
        <ShoppingBag className="h-20 w-20 text-muted-foreground/30" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Main image */}
      <div className={`kort relative overflow-hidden rounded-2xl bg-white ${background ? "aspect-[4/5] md:sticky md:top-24" : "aspect-square border"}`} style={background ? { background } : undefined}>
        <Image
          src={images[selectedImage]}
          alt={`${productName} - bilde ${selectedImage + 1}`}
          fill
          className="object-cover"
          sizes="(max-width: 768px) 100vw, 50vw"
          priority
        />
      </div>

      {/* Thumbnails */}
      {images.length > 1 && (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {images.map((image, index) => (
            <button
              key={index}
              type="button"
              aria-label={`Vis bilde ${index + 1}`}
              aria-current={selectedImage === index}
              onClick={() => setSelectedImage(index)}
              style={background ? { background } : undefined}
              className={`relative w-20 h-20 rounded-xl overflow-hidden shrink-0 border-2 bg-white transition-colors ${
                selectedImage === index
                  ? "border-primary"
                  : "border-transparent hover:border-muted-foreground/30"
              }`}
            >
              <Image
                src={image}
                alt={`${productName} - miniatyrbilde ${index + 1}`}
                fill
                className="object-cover"
                sizes="80px"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
