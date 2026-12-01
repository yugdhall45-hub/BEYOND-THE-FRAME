"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, Search, SlidersHorizontal, X } from "lucide-react";
import { PHOTO_CATEGORIES } from "@/lib/constants";
import type { Photograph } from "@/lib/types";
import { MasonryCard } from "@/components/gallery/MasonryCard";

interface ExploreClientProps {
  initialPhotographs: Photograph[];
  initialCategory: string;
  initialSearch: string;
  initialSort: "latest" | "trending";
}

export function ExploreClient({
  initialPhotographs,
  initialCategory,
  initialSearch,
  initialSort,
}: ExploreClientProps) {
  const router = useRouter();

  const [photographs, setPhotographs] = useState<Photograph[]>(initialPhotographs);
  const [category, setCategory] = useState(initialCategory);
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [sort, setSort] = useState<"latest" | "trending">(initialSort);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(false);

  const runQuery = useCallback(
    async (cat: string, q: string, s: "latest" | "trending") => {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      if (cat && cat !== "All") params.set("category", cat);
      if (q.trim()) params.set("search", q.trim());
      if (s === "trending") params.set("sort", "trending");

      const qs = params.toString();
      router.replace(qs ? `/explore?${qs}` : "/explore", { scroll: false });

      try {
        const res = await fetch(`/api/photographs?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("Failed to load photographs");
        const data = await res.json();
        setPhotographs(data.photographs ?? []);
      } catch {
        setError("We couldn't load the gallery right now. Please try again.");
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  // Debounce only when user types in searchInput after initial mount
  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    const t = setTimeout(() => {
      void runQuery(category, searchInput, sort);
    }, 280);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const handleCategoryChange = (nextCat: string) => {
    setCategory(nextCat);
    void runQuery(nextCat, searchInput, sort);
  };

  const handleSortChange = (nextSort: "latest" | "trending") => {
    setSort(nextSort);
    void runQuery(category, searchInput, nextSort);
  };

  const categories = ["All", ...PHOTO_CATEGORIES];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-12 sm:py-16 space-y-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-[#ddd4c6] pb-8">
        <div className="space-y-2 max-w-2xl">
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#8c6d46]">
            Community Archive
          </p>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#141311]">
            Explore Moments
          </h1>
          <p className="text-sm sm:text-base text-[#6f6b63]">
            Browse spontaneous captures by mood, subject, and light—and step inside any frame to
            read how others experienced it.
          </p>
        </div>

        <Link
          href="/upload"
          className="inline-flex items-center gap-2.5 bg-[#141311] text-[#faf8f4] px-5 py-3 text-xs uppercase tracking-[0.16em] hover:bg-[#2a2824] transition-colors self-start md:self-auto"
        >
          <Camera className="w-4 h-4" />
          <span>Share a Photograph</span>
        </Link>
      </div>

      {/* Search + Sort Bar */}
      <div className="flex flex-col lg:flex-row gap-4 lg:items-center justify-between">
        <div className="relative flex-1 max-w-xl">
          <Search className="w-4 h-4 text-[#6f6b63] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by title, story, location, or @photographer..."
            aria-label="Search photographs"
            className="w-full bg-[#faf8f4] border border-[#cfc5b4] pl-11 pr-10 py-3 text-sm text-[#141311] placeholder:text-[#8c867c] focus:outline-none focus:border-[#141311] transition-colors"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput("")}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6f6b63] hover:text-[#141311] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-[#6f6b63] mr-1" />
          <button
            type="button"
            onClick={() => handleSortChange("latest")}
            className={`px-4 py-2.5 text-xs uppercase tracking-[0.14em] border transition-colors cursor-pointer ${
              sort === "latest"
                ? "bg-[#141311] text-[#faf8f4] border-[#141311]"
                : "bg-transparent text-[#6f6b63] border-[#ddd4c6] hover:border-[#141311] hover:text-[#141311]"
            }`}
          >
            Latest
          </button>
          <button
            type="button"
            onClick={() => handleSortChange("trending")}
            className={`px-4 py-2.5 text-xs uppercase tracking-[0.14em] border transition-colors cursor-pointer ${
              sort === "trending"
                ? "bg-[#141311] text-[#faf8f4] border-[#141311]"
                : "bg-transparent text-[#6f6b63] border-[#ddd4c6] hover:border-[#141311] hover:text-[#141311]"
            }`}
          >
            Trending Perspectives
          </button>
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex flex-wrap gap-2">
        {categories.map((cat) => {
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => handleCategoryChange(cat)}
              className={`px-4 py-2 text-xs tracking-wide border transition-colors cursor-pointer ${
                active
                  ? "bg-[#f1ebe0] border-[#141311] text-[#141311] font-medium"
                  : "bg-[#faf8f4] border-[#ddd4c6] text-[#6f6b63] hover:border-[#8c6d46] hover:text-[#141311]"
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Results Area */}
      {error ? (
        <div className="border border-red-200 bg-red-50/70 p-8 text-center space-y-4">
          <p className="text-sm text-red-900">{error}</p>
          <button
            type="button"
            onClick={() => runQuery(category, searchInput, sort)}
            className="px-5 py-2.5 bg-[#141311] text-[#faf8f4] text-xs uppercase tracking-[0.14em] cursor-pointer"
          >
            Try Again
          </button>
        </div>
      ) : loading ? (
        <div className="columns-1 sm:columns-2 lg:columns-3 gap-8">
          {[320, 420, 280, 380, 300, 360].map((h, idx) => (
            <div key={idx} className="break-inside-avoid mb-8 space-y-3">
              <div
                style={{ height: `${h}px` }}
                className="w-full bg-[#e5dccd]/70 animate-pulse border border-[#ddd4c6]"
              />
              <div className="h-5 w-2/3 bg-[#e5dccd]/70 animate-pulse" />
              <div className="h-3 w-1/2 bg-[#e5dccd]/50 animate-pulse" />
            </div>
          ))}
        </div>
      ) : photographs.length === 0 ? (
        <div className="border border-[#ddd4c6] bg-[#f1ebe0]/40 p-12 sm:p-16 text-center space-y-4">
          <p className="font-editorial text-2xl sm:text-3xl text-[#141311]">
            No moments match this filter yet.
          </p>
          <p className="text-sm text-[#6f6b63] max-w-md mx-auto">
            Try clearing your search or switching categories—or be the first to contribute a
            photograph to this corner of the archive.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setCategory("All");
                setSearchInput("");
                void runQuery("All", "", sort);
              }}
              className="px-5 py-2.5 border border-[#141311] text-xs uppercase tracking-[0.14em] hover:bg-[#faf8f4] cursor-pointer"
            >
              Reset Filters
            </button>
            <Link
              href="/upload"
              className="px-5 py-2.5 bg-[#141311] text-[#faf8f4] text-xs uppercase tracking-[0.14em]"
            >
              Upload Photograph
            </Link>
          </div>
        </div>
      ) : (
        <div className="columns-1 sm:columns-2 lg:columns-3 gap-8">
          {photographs.map((photo) => (
            <MasonryCard key={photo.id} photograph={photo} />
          ))}
        </div>
      )}
    </div>
  );
}
