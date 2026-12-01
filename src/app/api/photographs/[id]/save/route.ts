import { NextResponse } from "next/server";
import { getCurrentUser, toggleSavePhotograph } from "@/lib/data";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in to save photographs." }, { status: 401 });
    }
    const { id } = await context.params;
    let collectionId: string | undefined;
    try {
      const body = await request.json();
      if (body?.collection_id) collectionId = String(body.collection_id);
    } catch {
      // Optional body
    }
    const res = await toggleSavePhotograph(user.id, id, collectionId);
    return NextResponse.json(res);
  } catch (err) {
    console.error("POST /api/photographs/[id]/save error:", err);
    return NextResponse.json({ error: "Could not save photograph." }, { status: 500 });
  }
}
