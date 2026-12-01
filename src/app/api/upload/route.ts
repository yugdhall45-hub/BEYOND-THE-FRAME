import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/data";
import { isPostgresConfigured, isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { pgSaveMediaFile } from "@/lib/data/pg-store";

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
};

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    const formData = await request.formData();
    const file = formData.get("file");
    const bucketParam = String(formData.get("bucket") ?? "photographs");
    const bucket = bucketParam === "avatars" ? "avatars" : "photographs";
    const allowRegistrationAvatar =
      bucket === "avatars" && String(formData.get("context") ?? "") === "register";

    if (!user && !allowRegistrationAvatar) {
      return NextResponse.json({ error: "Please sign in to upload media." }, { status: 401 });
    }

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No image file provided." }, { status: 400 });
    }

    const ext = ALLOWED_TYPES[file.type];
    if (!ext) {
      return NextResponse.json(
        { error: "Unsupported format. Please upload JPG, PNG, WebP, or AVIF." },
        { status: 400 }
      );
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Image is too large. Maximum size is 10 MB." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const ownerPrefix = user?.id ?? "guest";
    const filename = `${ownerPrefix}-${crypto.randomUUID()}.${ext}`;

    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      if (!supabase) {
        return NextResponse.json({ error: "Storage unavailable." }, { status: 500 });
      }
      const storagePath = `${ownerPrefix}/${filename}`;
      const { error } = await supabase.storage.from(bucket).upload(storagePath, buffer, {
        contentType: file.type,
        upsert: false,
      });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      const { data: pub } = supabase.storage.from(bucket).getPublicUrl(storagePath);
      return NextResponse.json({ url: pub.publicUrl });
    }

    if (isPostgresConfigured()) {
      await pgSaveMediaFile(bucket, filename, file.type, buffer);
      return NextResponse.json({ url: `/api/media/${bucket}/${filename}` });
    }

    const uploadDir = path.join(process.cwd(), ".data", "uploads", bucket);
    fs.mkdirSync(uploadDir, { recursive: true });
    fs.writeFileSync(path.join(uploadDir, filename), buffer);

    return NextResponse.json({ url: `/api/media/${bucket}/${filename}` });
  } catch (err) {
    console.error("POST /api/upload error:", err);
    return NextResponse.json({ error: "Image upload failed." }, { status: 500 });
  }
}
