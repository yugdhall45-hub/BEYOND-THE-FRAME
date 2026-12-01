import { NextResponse } from "next/server";
import { confirmPasswordReset, requestPasswordReset } from "@/lib/data";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = String(body.email ?? "").trim();
    if (!email) {
      return NextResponse.json({ error: "Email is required." }, { status: 400 });
    }
    const res = await requestPasswordReset(email);
    return NextResponse.json(res);
  } catch (err) {
    console.error("POST /api/auth/forgot-password error:", err);
    return NextResponse.json({ error: "Could not process reset request." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const res = await confirmPasswordReset({
      token: String(body.token ?? ""),
      newPassword: String(body.newPassword ?? ""),
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("PUT /api/auth/forgot-password error:", err);
    return NextResponse.json({ error: "Password reset failed." }, { status: 500 });
  }
}
