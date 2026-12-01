import Link from "next/link";
import { getCurrentUser, getPhotographById, listInterpretationsForPhoto } from "@/lib/data";
import { PhotographDetailClient } from "@/components/photograph/PhotographDetailClient";

export const dynamic = "force-dynamic";

export default async function PhotographDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const viewer = await getCurrentUser();
  const photograph = await getPhotographById(id, viewer?.id);

  if (!photograph) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-24 text-center space-y-5">
        <p className="text-[11px] uppercase tracking-[0.22em] text-[#8c6d46]">
          Frame Unavailable
        </p>
        <h1 className="font-editorial text-4xl text-[#141311]">
          This photograph could not be found.
        </h1>
        <p className="text-sm text-[#6f6b63]">
          It may have been removed by the photographer or set to private.
        </p>
        <Link
          href="/explore"
          className="inline-block px-6 py-3 bg-[#141311] text-[#faf8f4] text-xs uppercase tracking-[0.16em]"
        >
          Return to Explore
        </Link>
      </div>
    );
  }

  const interpretations = await listInterpretationsForPhoto(id, viewer?.id);

  return (
    <PhotographDetailClient
      initialPhotograph={photograph}
      initialInterpretations={interpretations}
    />
  );
}
