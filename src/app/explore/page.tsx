import { Suspense } from "react";
import { getCurrentUser, listPhotographs } from "@/lib/data";
import { ExploreClient } from "@/components/explore/ExploreClient";

export const dynamic = "force-dynamic";

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; search?: string; sort?: string }>;
}) {
  const params = await searchParams;
  const category = params.category || "All";
  const search = params.search || "";
  const sort = params.sort === "trending" ? "trending" : "latest";

  const viewer = await getCurrentUser();
  const initialPhotographs = await listPhotographs({
    category,
    search,
    sort,
    viewerId: viewer?.id,
  });

  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-16">
          <div className="h-12 w-64 bg-[#e5dccd] animate-pulse" />
        </div>
      }
    >
      <ExploreClient
        initialPhotographs={initialPhotographs}
        initialCategory={category}
        initialSearch={search}
        initialSort={sort}
      />
    </Suspense>
  );
}
