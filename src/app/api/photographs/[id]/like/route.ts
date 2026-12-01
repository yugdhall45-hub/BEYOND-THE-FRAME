import { NextResponse } from "next/server";
import { getCurrentUser, toggleLike } from "@/lib/data";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in to resonate with photographs." }, { status: 401 });
    }
    const { id } = await context.params;
    const res = await toggleLike(user.id, id);
    return NextResponse.json(res);
  } catch (err) {
    console.error("POST /api/photographs/[id]/like error:", err);
    return NextResponse.json({ error: "Could not update like." }, { status: 500 });
  }
}
