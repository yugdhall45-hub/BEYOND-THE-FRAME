import Link from "next/link";
import { ArrowRight, Camera, Eye, Sparkles } from "lucide-react";
import { getCurrentUser, listPhotographs } from "@/lib/data";
import { MasonryCard } from "@/components/gallery/MasonryCard";
import { Avatar } from "@/components/ui/Avatar";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const viewer = await getCurrentUser();
  const [featuredPhotos, allPhotos] = await Promise.all([
    listPhotographs({ featuredOnly: true, viewerId: viewer?.id, limit: 3 }),
    listPhotographs({ sort: "latest", viewerId: viewer?.id, limit: 12 }),
  ]);

  const heroPrimary = featuredPhotos[0] ?? allPhotos[0];
  const heroSecondary = featuredPhotos[1] ?? allPhotos[1];

  return (
    <div>
      {/* 1. Editorial Hero Section */}
      <section className="border-b border-[#ddd4c6] bg-[#faf8f4]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-14 sm:py-20 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            <div className="lg:col-span-7 space-y-7">
              <div className="inline-flex items-center gap-2.5 text-[11px] uppercase tracking-[0.22em] text-[#8c6d46] border border-[#ddd4c6] bg-[#f1ebe0]/60 px-3.5 py-1.5">
                <span>BEYOND THE FRAME</span>
                <span className="text-[#cfc5b4]">·</span>
                <span>Every picture has a different meaning to every person</span>
              </div>

              <h1 className="font-editorial text-4xl sm:text-6xl lg:text-[4.25rem] leading-[1.04] tracking-[-0.015em] text-[#141311]">
                You Captured It.
                <br />
                <span className="italic font-normal text-[#2a2824]">What Do Others See?</span>
              </h1>

              <p className="text-base sm:text-lg text-[#6f6b63] max-w-xl leading-relaxed">
                A quiet home for everyday photographs, street accidents, shafts of light, and
                fleeting moments. Share what caught your eye—then discover the memories, emotions,
                and stories strangers read inside your frame before you reveal your own.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Link
                  href="/explore"
                  className="inline-flex items-center gap-3 bg-[#141311] text-[#faf8f4] px-7 py-4 text-xs uppercase tracking-[0.18em] hover:bg-[#2a2824] transition-colors"
                >
                  <span>Explore Moments</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/upload"
                  className="inline-flex items-center gap-3 border border-[#141311] text-[#141311] px-7 py-4 text-xs uppercase tracking-[0.18em] hover:bg-[#f1ebe0] transition-colors"
                >
                  <Camera className="w-4 h-4" />
                  <span>Share Your First Moment</span>
                </Link>
              </div>
            </div>

            {/* Hero Editorial Diptych */}
            <div className="lg:col-span-5">
              <div className="grid grid-cols-12 gap-4 items-end">
                {heroPrimary && (
                  <Link
                    href={`/photographs/${heroPrimary.id}`}
                    className="col-span-7 group block"
                  >
                    <div className="overflow-hidden border border-[#ddd4c6] bg-[#e5dccd] aspect-[3/4]">
                      <img
                        src={heroPrimary.image_url}
                        alt={heroPrimary.title}
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="mt-2.5 flex items-center justify-between text-xs text-[#6f6b63]">
                      <span className="font-editorial text-sm text-[#141311] truncate">
                        {heroPrimary.title}
                      </span>
                      <span className="shrink-0">
                        {heroPrimary.interpretations_count} views
                      </span>
                    </div>
                  </Link>
                )}

                {heroSecondary && (
                  <Link
                    href={`/photographs/${heroSecondary.id}`}
                    className="col-span-5 group block pb-6"
                  >
                    <div className="overflow-hidden border border-[#ddd4c6] bg-[#e5dccd] aspect-[4/5]">
                      <img
                        src={heroSecondary.image_url}
                        alt={heroSecondary.title}
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="mt-2.5 text-xs text-[#6f6b63]">
                      <span className="font-editorial text-sm text-[#141311] block truncate">
                        {heroSecondary.title}
                      </span>
                      <span>@{heroSecondary.author?.username}</span>
                    </div>
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Featured Photographs of the Day */}
      {featuredPhotos.length > 0 && (
        <section className="border-b border-[#ddd4c6] bg-[#f1ebe0]/45">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-16 sm:py-20">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-[11px] uppercase tracking-[0.22em] text-[#8c6d46] mb-2">
                  Curated Selection
                </p>
                <h2 className="font-editorial text-3xl sm:text-4xl text-[#141311]">
                  Featured Photographs of the Day
                </h2>
              </div>
              <Link
                href="/explore?sort=trending"
                className="text-xs uppercase tracking-[0.16em] text-[#2a2824] hover:text-[#141311] inline-flex items-center gap-2 border-b border-[#141311] pb-1 self-start sm:self-auto"
              >
                <span>Trending Perspectives</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {featuredPhotos.map((photo) => (
                <article key={photo.id} className="group flex flex-col">
                  <Link href={`/photographs/${photo.id}`} className="block">
                    <div className="overflow-hidden border border-[#ddd4c6] bg-[#e5dccd] aspect-[4/5]">
                      <img
                        src={photo.image_url}
                        alt={photo.title}
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                      />
                    </div>
                  </Link>
                  <div className="pt-4 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                      <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.16em] text-[#6f6b63] mb-1.5">
                        <span>{photo.category}</span>
                        <span>{photo.interpretations_count} interpretations</span>
                      </div>
                      <Link
                        href={`/photographs/${photo.id}`}
                        className="font-editorial text-2xl text-[#141311] hover:text-[#8c6d46] transition-colors block"
                      >
                        {photo.title}
                      </Link>
                      <p className="mt-1.5 text-sm text-[#6f6b63] line-clamp-2 leading-relaxed">
                        {photo.capture_prompt}
                      </p>
                    </div>

                    {photo.author && (
                      <Link
                        href={`/profile/${photo.author.username}`}
                        className="inline-flex items-center gap-2 pt-2 text-xs text-[#2a2824] hover:text-[#141311]"
                      >
                        <Avatar
                          src={photo.author.avatar_url}
                          name={photo.author.display_name}
                          size="xs"
                        />
                        <span>{photo.author.display_name}</span>
                        <span className="text-[#6f6b63]">@{photo.author.username}</span>
                      </Link>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 3. Masonry Photography Feed */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-16 sm:py-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-12">
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#8c6d46] mb-2">
              Open Gallery
            </p>
            <h2 className="font-editorial text-3xl sm:text-4xl text-[#141311]">
              Recent Moments & Unplanned Frames
            </h2>
          </div>
          <Link
            href="/explore"
            className="text-xs uppercase tracking-[0.16em] text-[#2a2824] hover:text-[#141311] inline-flex items-center gap-2 border-b border-[#141311] pb-1 self-start sm:self-auto"
          >
            <span>Open Full Explore Archive</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="columns-1 sm:columns-2 lg:columns-3 gap-8">
          {allPhotos.map((photo) => (
            <MasonryCard key={photo.id} photograph={photo} />
          ))}
        </div>
      </section>

      {/* 4. How the Community Works */}
      <section
        id="how-it-works"
        className="border-t border-[#ddd4c6] bg-[#141311] text-[#faf8f4]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-20 sm:py-24">
          <div className="max-w-2xl mb-14">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#cfc5b4] mb-3">
              The Ritual
            </p>
            <h2 className="font-editorial text-3xl sm:text-5xl leading-tight">
              A photograph is only half-finished until someone else looks at it.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-10 border-t border-[#2a2824] pt-12">
            <div className="space-y-4">
              <div className="flex items-center justify-between text-[#8c6d46]">
                <span className="font-editorial text-3xl">01</span>
                <Camera className="w-5 h-5" />
              </div>
              <h3 className="font-editorial text-2xl">Capture the Everyday</h3>
              <p className="text-sm text-[#cfc5b4] leading-relaxed">
                Upload a spontaneous frame—a shadow across a stairwell, rain on steamed glass, an
                empty chair—and write down what made you press the shutter.
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between text-[#8c6d46]">
                <span className="font-editorial text-3xl">02</span>
                <Eye className="w-5 h-5" />
              </div>
              <h3 className="font-editorial text-2xl">Gather Diverse Meanings</h3>
              <p className="text-sm text-[#cfc5b4] leading-relaxed">
                Visitors answer one prompt: <em>“What do you see in this picture?”</em> Where you
                felt solitude, another person may read quiet hope, memory, or warmth.
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between text-[#8c6d46]">
                <span className="font-editorial text-3xl">03</span>
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="font-editorial text-2xl">Reveal Your Story</h3>
              <p className="text-sm text-[#cfc5b4] leading-relaxed">
                Keep your own personal meaning veiled while interpretations arrive, then reveal it
                when you are ready—turning a single image into a shared conversation.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
