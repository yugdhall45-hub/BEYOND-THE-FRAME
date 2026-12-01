import { NextResponse } from "next/server";
import { createCollection, getCurrentUser, getUserCollections } from "@/lib/data";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ collections: [] });
    }
    const collections = await getUserCollections(user.id);
    return NextResponse.json({ collections });
  } catch (err) {
    console.error("GET /api/collections error:", err);
    return NextResponse.json({ error: "Failed to load collections." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const body = await request.json();
    const res = await createCollection(user.id, {
      name: String(body.name ?? ""),
      description: body.description ? String(body.description) : "",
      is_private: Boolean(body.is_private),
    });
    if (res.error) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({ collection: res.collection }, { status: 201 });
  } catch (err) {
    console.error("POST /api/collections error:", err);
    return NextResponse.json({ error: "Failed to create collection." }, { status: 500 });
  }
}
