import Link from "next/link";
import {
  getBackendMode,
  getCurrentUser,
  getFollowLists,
  getNotifications,
  getSavedPhotographs,
  getUserCollections,
  listInterpretationsByUser,
  listPhotographs,
} from "@/lib/data";
import { remoteGetDashboardBundle } from "@/lib/data/remote-store";
import { DashboardClient } from "@/components/dashboard/DashboardClient";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const params = await searchParams;
  const user = await getCurrentUser();

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-24 text-center space-y-6">
        <p className="text-[11px] uppercase tracking-[0.22em] text-[#8c6d46]">
          Personal Studio
        </p>
        <h1 className="font-editorial text-4xl sm:text-5xl text-[#141311]">
          Sign in to open your dashboard
        </h1>
        <p className="text-sm text-[#6f6b63]">
          Manage your uploaded photographs, revisit interpretations you’ve shared, curate saved
          collections, and review recent notifications.
        </p>
        <div className="flex justify-center gap-4">
          <Link
            href="/login?next=/dashboard"
            className="px-7 py-3.5 bg-[#141311] text-[#faf8f4] text-xs uppercase tracking-[0.16em]"
          >
            Sign In
          </Link>
          <Link
            href="/register"
            className="px-7 py-3.5 border border-[#141311] text-[#141311] text-xs uppercase tracking-[0.16em]"
          >
            Join Free
          </Link>
        </div>
      </div>
    );
  }

  if (getBackendMode() === "remote") {
    const bundle = await remoteGetDashboardBundle();
    return (
      <DashboardClient
        profile={user}
        initialPhotos={bundle?.photos ?? []}
        initialInterpretations={bundle?.interpretations ?? []}
        initialSaved={bundle?.saved ?? []}
        initialCollections={bundle?.collections ?? []}
        followers={bundle?.followers ?? []}
        following={bundle?.following ?? []}
        initialNotifications={bundle?.notifications ?? []}
        defaultTab={params.tab}
      />
    );
  }

  const [photos, interpretations, saved, collections, followLists, notifications] =
    await Promise.all([
      listPhotographs({ authorId: user.id, viewerId: user.id }),
      listInterpretationsByUser(user.id),
      getSavedPhotographs(user.id, user.id),
      getUserCollections(user.id),
      getFollowLists(user.id, user.id),
      getNotifications(user.id),
    ]);

  return (
    <DashboardClient
      profile={user}
      initialPhotos={photos}
      initialInterpretations={interpretations}
      initialSaved={saved}
      initialCollections={collections}
      followers={followLists.followers}
      following={followLists.following}
      initialNotifications={notifications}
      defaultTab={params.tab}
    />
  );
}
