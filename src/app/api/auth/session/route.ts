import { NextResponse } from "next/server";
import { getBackendMode, getCurrentUser } from "@/lib/data";

export async function GET() {
  try {
    const user = await getCurrentUser();
    return NextResponse.json({ user, mode: getBackendMode() });
  } catch (err) {
    console.error("GET /api/auth/session error:", err);
    return NextResponse.json({ user: null, mode: getBackendMode() }, { status: 500 });
  }
}
