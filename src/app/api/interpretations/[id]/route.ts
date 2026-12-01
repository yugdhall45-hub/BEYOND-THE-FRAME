import { NextResponse } from "next/server";
import { deleteInterpretation, getCurrentUser } from "@/lib/data";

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
    const res = await deleteInterpretation(user.id, id);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status ?? 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/interpretations/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete interpretation." }, { status: 500 });
  }
}
