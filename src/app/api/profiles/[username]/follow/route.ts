import { NextResponse } from "next/server";
import { getCurrentUser, getProfileByUsername, toggleFollow } from "@/lib/data";

export async function POST(
  _request: Request,
  context: { params: Promise<{ username: string }> }
) {
  try {
    const viewer = await getCurrentUser();
    if (!viewer) {
      return NextResponse.json({ error: "Please sign in to follow photographers." }, { status: 401 });
    }
    const { username } = await context.params;
    const target = await getProfileByUsername(username, viewer.id);
    if (!target) {
      return NextResponse.json({ error: "Photographer not found." }, { status: 404 });
    }
    const res = await toggleFollow(viewer.id, target.id);
    if ("error" in res && res.error) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json(res);
  } catch (err) {
    console.error("POST /api/profiles/[username]/follow error:", err);
    return NextResponse.json({ error: "Could not update follow status." }, { status: 500 });
  }
}
