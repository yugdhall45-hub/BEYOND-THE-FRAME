import { NextResponse } from "next/server";
import { createReport, getCurrentUser } from "@/lib/data";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in to submit a report." }, { status: 401 });
    }
    const body = await request.json();
    const targetType = body.target_type;
    if (!["photograph", "interpretation", "comment", "profile"].includes(targetType)) {
      return NextResponse.json({ error: "Invalid report target." }, { status: 400 });
    }
    const res = await createReport(user.id, {
      target_type: targetType,
      target_id: String(body.target_id ?? ""),
      reason: String(body.reason ?? ""),
      details: body.details ? String(body.details) : "",
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({ ok: true, message: "Thank you. Our community moderators will review this." });
  } catch (err) {
    console.error("POST /api/reports error:", err);
    return NextResponse.json({ error: "Could not submit report." }, { status: 500 });
  }
}
