"use client";

import React from "react";
import Link from "next/link";
import { MessageCircle, Heart } from "lucide-react";
import type { Photograph } from "@/lib/types";
import { Avatar } from "@/components/ui/Avatar";

interface MasonryCardProps {
  photograph: Photograph;
}

export function MasonryCard({ photograph }: MasonryCardProps) {
  return (
    <article className="break-inside-avoid mb-8 group">
      <Link href={`/photographs/${photograph.id}`} className="block">
        <div className="relative overflow-hidden bg-[#e5dccd] border border-[#ddd4c6]/80">
          <img
            src={photograph.image_url}
            alt={photograph.title}
            loading="lazy"
            className="w-full h-auto block object-cover transition-transform duration-700 ease-out group-hover:scale-[1.025]"
          />

          {/* Subtle Editorial Hover Veil */}
          <div className="
            absolute inset-0 bg-gradient-to-t from-[#141311]/75 via-[#141311]/10 to-transparent
            opacity-0 group-hover:opacity-100 transition-opacity duration-300
            flex flex-col justify-between p-4 sm:p-5
          ">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-[0.18em] bg-[#faf8f4]/90 text-[#141311] px-2.5 py-1">
                {photograph.category}
              </span>
              {photograph.meaning_revealed && (
                <span className="text-[10px] uppercase tracking-[0.14em] bg-[#141311]/80 text-[#faf8f4] px-2.5 py-1">
                  Meaning Revealed
                </span>
              )}
            </div>

            <div className="text-[#faf8f4] space-y-1.5">
              <p className="font-editorial italic text-sm sm:text-base line-clamp-2 text-[#f1ebe0]">
                “{photograph.capture_prompt}”
              </p>
              <div className="flex items-center gap-4 text-[11px] tracking-wider uppercase text-[#ddd4c6]">
                <span className="inline-flex items-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5" />
                  {photograph.interpretations_count}{" "}
                  {photograph.interpretations_count === 1 ? "perspective" : "perspectives"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5" />
                  {photograph.likes_count}
                </span>
              </div>
            </div>
          </div>
        </div>
      </Link>

      {/* Gallery Placard Metadata Below Photo */}
      <div className="pt-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            href={`/photographs/${photograph.id}`}
            className="font-editorial text-lg sm:text-xl text-[#141311] leading-snug hover:text-[#8c6d46] transition-colors block truncate"
          >
            {photograph.title}
          </Link>
          {photograph.description && (
            <p className="text-xs text-[#6f6b63] line-clamp-1 mt-0.5">{photograph.description}</p>
          )}
        </div>

        {photograph.author && (
          <Link
            href={`/profile/${photograph.author.username}`}
            className="flex items-center gap-1.5 shrink-0 pt-0.5 text-xs text-[#6f6b63] hover:text-[#141311] transition-colors"
          >
            <Avatar
              src={photograph.author.avatar_url}
              name={photograph.author.display_name}
              size="xs"
            />
            <span className="hidden sm:inline">@{photograph.author.username}</span>
          </Link>
        )}
      </div>
    </article>
  );
}
