import { NextResponse } from "next/server";
import { getCurrentUser, updateProfile } from "@/lib/data";

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const body = await request.json();
    const res = await updateProfile(user.id, {
      display_name: body.display_name,
      username: body.username,
      bio: body.bio,
      location: body.location,
      avatar_url: body.avatar_url,
      is_private: typeof body.is_private === "boolean" ? body.is_private : undefined,
    });
    if (res.error) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({ profile: res.profile });
  } catch (err) {
    console.error("PATCH /api/profiles/me error:", err);
    return NextResponse.json({ error: "Failed to update profile." }, { status: 500 });
  }
}
