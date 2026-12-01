import { NextResponse } from "next/server";
import {
  deletePhotograph,
  getCurrentUser,
  getPhotographById,
  listInterpretationsForPhoto,
  updatePhotograph,
} from "@/lib/data";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const viewer = await getCurrentUser();
    const photograph = await getPhotographById(id, viewer?.id);
    if (!photograph) {
      return NextResponse.json({ error: "Photograph not found." }, { status: 404 });
    }
    const interpretations = await listInterpretationsForPhoto(id, viewer?.id);
    return NextResponse.json({ photograph, interpretations });
  } catch (err) {
    console.error("GET /api/photographs/[id] error:", err);
    return NextResponse.json({ error: "Failed to load photograph." }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const { id } = await context.params;
    const body = await request.json();

    const res = await updatePhotograph(user.id, id, {
      title: body.title,
      description: body.description,
      category: body.category,
      location: body.location,
      date_captured: body.date_captured,
      capture_prompt: body.capture_prompt,
      personal_meaning: body.personal_meaning,
      meaning_revealed:
        typeof body.meaning_revealed === "boolean" ? body.meaning_revealed : undefined,
      visibility: body.visibility,
    });

    if (res.error) {
      return NextResponse.json({ error: res.error }, { status: res.status ?? 400 });
    }
    return NextResponse.json({ photograph: res.photograph });
  } catch (err) {
    console.error("PATCH /api/photographs/[id] error:", err);
    return NextResponse.json({ error: "Failed to update photograph." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const { id } = await context.params;
    const res = await deletePhotograph(user.id, id);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status ?? 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/photographs/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete photograph." }, { status: 500 });
  }
}
