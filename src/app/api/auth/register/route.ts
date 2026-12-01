import { NextResponse } from "next/server";
import { registerUser } from "@/lib/data";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const res = await registerUser({
      email: String(body.email ?? ""),
      password: String(body.password ?? ""),
      username: String(body.username ?? ""),
      display_name: String(body.display_name ?? ""),
      bio: body.bio ? String(body.bio) : "",
      avatar_url: body.avatar_url ? String(body.avatar_url) : "",
    });
    if (res.error) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({ user: res.user }, { status: 201 });
  } catch (err) {
    console.error("POST /api/auth/register error:", err);
    return NextResponse.json({ error: "Registration failed." }, { status: 500 });
  }
}
