import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { isPostgresConfigured } from "@/lib/env";
import { pgGetMediaFile } from "@/lib/data/pg-store";

const MIME_MAP: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ bucket: string; filename: string }> }
) {
  const { bucket, filename } = await context.params;
  if (bucket !== "photographs" && bucket !== "avatars") {
    return NextResponse.json({ error: "Invalid bucket" }, { status: 400 });
  }

  const safeName = path.basename(filename);

  if (isPostgresConfigured()) {
    const media = await pgGetMediaFile(bucket, safeName);
    if (!media) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return new NextResponse(new Uint8Array(media.data), {
      headers: {
        "Content-Type": media.content_type,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  }

  const filePath = path.join(process.cwd(), ".data", "uploads", bucket, safeName);
  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const ext = path.extname(safeName).toLowerCase();
  const contentType = MIME_MAP[ext] ?? "application/octet-stream";
  const fileBuffer = fs.readFileSync(filePath);

  return new NextResponse(fileBuffer, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
