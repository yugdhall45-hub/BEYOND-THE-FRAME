import { NextResponse } from "next/server";
import {
  getCurrentUser,
  getFollowLists,
  getProfileByUsername,
  getSavedPhotographs,
  listInterpretationsByUser,
  listPhotographs,
} from "@/lib/data";

export async function GET(
  _request: Request,
  context: { params: Promise<{ username: string }> }
) {
  try {
    const { username } = await context.params;
    const viewer = await getCurrentUser();
    const profile = await getProfileByUsername(username, viewer?.id);
    if (!profile) {
      return NextResponse.json({ error: "Photographer not found." }, { status: 404 });
    }

    const isOwner = viewer?.id === profile.id;
    const hidePrivate = profile.is_private && !isOwner;

    if (hidePrivate) {
      return NextResponse.json({
        profile,
        photographs: [],
        interpretations: [],
        saved: [],
        followers: [],
        following: [],
      });
    }

    const [photographs, interpretations, saved, followLists] = await Promise.all([
      listPhotographs({ authorId: profile.id, viewerId: viewer?.id }),
      listInterpretationsByUser(profile.id),
      getSavedPhotographs(profile.id, viewer?.id),
      getFollowLists(profile.id, viewer?.id),
    ]);

    return NextResponse.json({
      profile,
      photographs,
      interpretations,
      saved,
      followers: followLists.followers,
      following: followLists.following,
    });
  } catch (err) {
    console.error("GET /api/profiles/[username] error:", err);
    return NextResponse.json({ error: "Failed to load profile." }, { status: 500 });
  }
}
