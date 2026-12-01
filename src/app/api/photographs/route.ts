import { NextResponse } from "next/server";
import { createPhotograph, getCurrentUser, listPhotographs } from "@/lib/data";
import { PHOTO_CATEGORIES, type PhotoCategory } from "@/lib/constants";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category") ?? "All";
    const search = searchParams.get("search") ?? "";
    const sort = searchParams.get("sort") === "trending" ? "trending" : "latest";
    const featuredOnly = searchParams.get("featured") === "true";
    const limitParam = searchParams.get("limit");
    const limit = limitParam ? Number(limitParam) : undefined;

    const viewer = await getCurrentUser();
    const photographs = await listPhotographs({
      category,
      search,
      sort,
      viewerId: viewer?.id,
      featuredOnly,
      limit,
    });

    return NextResponse.json({ photographs });
  } catch (err) {
    console.error("GET /api/photographs error:", err);
    return NextResponse.json({ error: "Failed to load photographs." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in to share a photograph." }, { status: 401 });
    }

    const body = await request.json();
    const category = String(body.category ?? "") as PhotoCategory;
    if (!PHOTO_CATEGORIES.includes(category)) {
      return NextResponse.json({ error: "Please choose a valid category." }, { status: 400 });
    }

    const res = await createPhotograph(user.id, {
      title: String(body.title ?? ""),
      description: String(body.description ?? ""),
      image_url: String(body.image_url ?? ""),
      aspect_ratio: body.aspect_ratio ? String(body.aspect_ratio) : "4/5",
      category,
      location: body.location ? String(body.location) : "",
      date_captured: body.date_captured ? String(body.date_captured) : null,
      capture_prompt: String(body.capture_prompt ?? ""),
      personal_meaning: body.personal_meaning ? String(body.personal_meaning) : "",
      visibility:
        body.visibility === "followers" || body.visibility === "private"
          ? body.visibility
          : "public",
    });

    if (res.error) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({ photograph: res.photograph }, { status: 201 });
  } catch (err) {
    console.error("POST /api/photographs error:", err);
    return NextResponse.json({ error: "Failed to publish photograph." }, { status: 500 });
  }
}
