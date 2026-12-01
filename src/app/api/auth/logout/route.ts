import { NextResponse } from "next/server";
import { logoutUser } from "@/lib/data";

export async function POST() {
  try {
    await logoutUser();
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/auth/logout error:", err);
    return NextResponse.json({ error: "Logout failed." }, { status: 500 });
  }
}
