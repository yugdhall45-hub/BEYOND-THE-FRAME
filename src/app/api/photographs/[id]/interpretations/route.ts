import { NextResponse } from "next/server";
import {
  createInterpretation,
  getCurrentUser,
  listInterpretationsForPhoto,
} from "@/lib/data";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const viewer = await getCurrentUser();
    const interpretations = await listInterpretationsForPhoto(id, viewer?.id);
    return NextResponse.json({ interpretations });
  } catch (err) {
    console.error("GET /api/photographs/[id]/interpretations error:", err);
    return NextResponse.json({ error: "Failed to load interpretations." }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to share your interpretation." },
        { status: 401 }
      );
    }
    const { id } = await context.params;
    const body = await request.json();
    const res = await createInterpretation(user.id, {
      photograph_id: id,
      content: String(body.content ?? ""),
      emotion: String(body.emotion ?? "Contemplation"),
    });
    if (res.error) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({ interpretation: res.interpretation }, { status: 201 });
  } catch (err) {
    console.error("POST /api/photographs/[id]/interpretations error:", err);
    return NextResponse.json({ error: "Failed to submit interpretation." }, { status: 500 });
  }
}
