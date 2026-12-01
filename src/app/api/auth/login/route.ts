import { NextResponse } from "next/server";
import { loginUser } from "@/lib/data";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const res = await loginUser({
      email: String(body.email ?? ""),
      password: String(body.password ?? ""),
    });
    if (res.error) {
      return NextResponse.json({ error: res.error }, { status: 401 });
    }
    return NextResponse.json({ user: res.user });
  } catch (err) {
    console.error("POST /api/auth/login error:", err);
    return NextResponse.json({ error: "Sign in failed." }, { status: 500 });
  }
}
