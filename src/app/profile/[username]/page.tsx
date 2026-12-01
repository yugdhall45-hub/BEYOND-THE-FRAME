import Link from "next/link";
import {
  getCurrentUser,
  getFollowLists,
  getProfileByUsername,
  getSavedPhotographs,
  listInterpretationsByUser,
  listPhotographs,
} from "@/lib/data";
import { ProfileClient } from "@/components/profile/ProfileClient";

export const dynamic = "force-dynamic";

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const viewer = await getCurrentUser();
  const profile = await getProfileByUsername(username, viewer?.id);

  if (!profile) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-24 text-center space-y-5">
        <p className="text-[11px] uppercase tracking-[0.22em] text-[#8c6d46]">
          Photographer Not Found
        </p>
        <h1 className="font-editorial text-4xl text-[#141311]">
          We couldn’t find @{username}.
        </h1>
        <Link
          href="/explore"
          className="inline-block px-6 py-3 bg-[#141311] text-[#faf8f4] text-xs uppercase tracking-[0.16em]"
        >
          Back to Explore
        </Link>
      </div>
    );
  }

  const isOwner = viewer?.id === profile.id;
  const hidePrivate = profile.is_private && !isOwner;

  const [photographs, interpretations, saved, followLists] = hidePrivate
    ? [[], [], [], { followers: [], following: [] }]
    : await Promise.all([
        listPhotographs({ authorId: profile.id, viewerId: viewer?.id }),
        listInterpretationsByUser(profile.id),
        getSavedPhotographs(profile.id, viewer?.id),
        getFollowLists(profile.id, viewer?.id),
      ]);

  return (
    <ProfileClient
      initialProfile={profile}
      photographs={photographs}
      interpretations={interpretations}
      saved={saved}
      followers={followLists.followers}
      following={followLists.following}
    />
  );
}
