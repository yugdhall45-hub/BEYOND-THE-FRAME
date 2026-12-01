import { NextResponse } from "next/server";
import { createComment, getCurrentUser } from "@/lib/data";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in to reply." }, { status: 401 });
    }
    const body = await request.json();
    const res = await createComment(user.id, {
      photograph_id: String(body.photograph_id ?? ""),
      interpretation_id: body.interpretation_id ? String(body.interpretation_id) : null,
      content: String(body.content ?? ""),
    });
    if (res.error) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({ comment: res.comment }, { status: 201 });
  } catch (err) {
    console.error("POST /api/comments error:", err);
    return NextResponse.json({ error: "Failed to post comment." }, { status: 500 });
  }
}
