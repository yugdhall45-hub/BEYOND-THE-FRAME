import { NextResponse } from "next/server";
import { getBackendMode } from "@/lib/data";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "beyond-the-frame",
    mode: getBackendMode(),
    timestamp: new Date().toISOString(),
  });
}
