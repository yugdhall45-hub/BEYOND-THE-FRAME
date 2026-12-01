import "dotenv/config";
import crypto from "node:crypto";
import path from "node:path";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import multer from "multer";
import { ensureDb } from "./db.js";
import {
  clearSessionCookie,
  extractUserIdFromRequest,
  hashPassword,
  setSessionCookie,
  verifyPassword,
} from "./auth.js";

const app = express();
const PORT = Number(process.env.PORT || 4000);

const PHOTO_CATEGORIES = [
  "Nature",
  "Street Photography",
  "Architecture",
  "People",
  "Abstract",
  "Everyday Moments",
  "Shadows & Light",
  "Random Captures",
];

const ALLOWED_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: "2mb" }));

async function rowToProfile(pool, row, viewerId = null) {
  const id = String(row.id);
  const [f1, f2, f3, f4] = await Promise.all([
    pool.query("SELECT COUNT(*) AS c FROM beyond_the_frame.follows WHERE following_id = $1", [id]),
    pool.query("SELECT COUNT(*) AS c FROM beyond_the_frame.follows WHERE follower_id = $1", [id]),
    pool.query(
      "SELECT COUNT(*) AS c FROM beyond_the_frame.photographs WHERE user_id = $1 AND moderation_status <> 'hidden'",
      [id]
    ),
    pool.query(
      "SELECT COUNT(*) AS c FROM beyond_the_frame.interpretations WHERE user_id = $1 AND moderation_status <> 'hidden'",
      [id]
    ),
  ]);

  let isFollowing = false;
  if (viewerId && viewerId !== id) {
    const fRes = await pool.query(
      "SELECT 1 FROM beyond_the_frame.follows WHERE follower_id = $1 AND following_id = $2",
      [viewerId, id]
    );
    isFollowing = fRes.rowCount > 0;
  }

  return {
    id,
    username: String(row.username),
    display_name: String(row.display_name),
    email: row.email ? String(row.email) : undefined,
    bio: String(row.bio ?? ""),
    avatar_url: String(row.avatar_url ?? ""),
    location: String(row.location ?? ""),
    is_private: Boolean(row.is_private),
    created_at: new Date(row.created_at).toISOString(),
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
    followers_count: Number(f1.rows[0]?.c ?? 0),
    following_count: Number(f2.rows[0]?.c ?? 0),
    photographs_count: Number(f3.rows[0]?.c ?? 0),
    interpretations_count: Number(f4.rows[0]?.c ?? 0),
    is_following: isFollowing,
  };
}

async function hydratePhotograph(pool, row, viewerId = null) {
  const id = String(row.id);
  const userId = String(row.user_id);

  const authorRes = await pool.query(
    "SELECT id, username, display_name, bio, avatar_url, location, is_private, created_at FROM beyond_the_frame.profiles WHERE id = $1",
    [userId]
  );

  let viewerHasLiked = false;
  let viewerHasSaved = false;
  let viewerSavedCollectionIds = [];
  let viewerHasInterpreted = false;

  if (viewerId) {
    const [likeR, saveR, interpR] = await Promise.all([
      pool.query(
        "SELECT 1 FROM beyond_the_frame.likes WHERE photograph_id = $1 AND user_id = $2",
        [id, viewerId]
      ),
      pool.query(
        "SELECT collection_id FROM beyond_the_frame.collection_items WHERE photograph_id = $1 AND user_id = $2",
        [id, viewerId]
      ),
      pool.query(
        "SELECT 1 FROM beyond_the_frame.interpretations WHERE photograph_id = $1 AND user_id = $2",
        [id, viewerId]
      ),
    ]);
    viewerHasLiked = likeR.rowCount > 0;
    viewerSavedCollectionIds = saveR.rows.map((r) => r.collection_id);
    viewerHasSaved = viewerSavedCollectionIds.length > 0;
    viewerHasInterpreted = interpR.rowCount > 0;
  }

  const meaningRevealed = Boolean(row.meaning_revealed);
  const isOwner = viewerId === userId;
  const rawMeaning = String(row.personal_meaning ?? "");

  return {
    id,
    user_id: userId,
    title: String(row.title),
    description: String(row.description ?? ""),
    image_url: String(row.image_url),
    aspect_ratio: String(row.aspect_ratio ?? "4/5"),
    category: String(row.category),
    location: String(row.location ?? ""),
    date_captured: row.date_captured ? String(row.date_captured) : null,
    capture_prompt: String(row.capture_prompt ?? ""),
    personal_meaning: meaningRevealed || isOwner ? rawMeaning : "",
    meaning_revealed: meaningRevealed,
    visibility: String(row.visibility ?? "public"),
    is_featured: Boolean(row.is_featured),
    moderation_status: String(row.moderation_status ?? "approved"),
    likes_count: Number(row.likes_count ?? 0),
    interpretations_count: Number(row.interpretations_count ?? 0),
    saves_count: Number(row.saves_count ?? 0),
    created_at: new Date(row.created_at).toISOString(),
    updated_at: new Date(row.updated_at).toISOString(),
    author: authorRes.rows[0] ? await rowToProfile(pool, authorRes.rows[0], viewerId) : undefined,
    viewer_has_liked: viewerHasLiked,
    viewer_has_saved: viewerHasSaved,
    viewer_saved_collection_ids: viewerSavedCollectionIds,
    viewer_has_interpreted: viewerHasInterpreted,
  };
}

// Root API metadata (Backend only — no frontend HTML)
app.get("/", (_req, res) => {
  res.json({
    service: "BEYOND THE FRAME — Backend API",
    tagline: "Every picture has a different meaning to every person.",
    status: "ok",
    health: "/api/health",
    endpoints: [
      "/api/auth/session",
      "/api/auth/register",
      "/api/auth/login",
      "/api/auth/logout",
      "/api/auth/forgot-password",
      "/api/upload",
      "/api/media/:bucket/:filename",
      "/api/photographs",
      "/api/photographs/:id",
      "/api/photographs/:id/like",
      "/api/photographs/:id/save",
      "/api/photographs/:id/interpretations",
      "/api/interpretations/:id",
      "/api/comments",
      "/api/profiles/:username",
      "/api/profiles/me",
      "/api/profiles/:username/follow",
      "/api/collections",
      "/api/notifications",
      "/api/reports",
    ],
  });
});

app.get("/api/health", async (_req, res) => {
  try {
    const pool = await ensureDb();
    await pool.query("SELECT 1");
    res.json({
      ok: true,
      service: "beyond-the-frame-backend",
      database: "postgres",
      schema: "beyond_the_frame",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Auth endpoints
app.get("/api/auth/session", async (req, res) => {
  try {
    const uid = extractUserIdFromRequest(req);
    if (!uid) return res.json({ user: null, mode: "postgres" });
    const pool = await ensureDb();
    const profRes = await pool.query("SELECT * FROM beyond_the_frame.profiles WHERE id = $1", [uid]);
    const user = profRes.rows[0] ? await rowToProfile(pool, profRes.rows[0], uid) : null;
    res.json({ user, mode: "postgres" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ user: null, mode: "postgres" });
  }
});

app.post("/api/auth/register", async (req, res) => {
  try {
    const pool = await ensureDb();
    const email = String(req.body.email ?? "").trim().toLowerCase();
    const password = String(req.body.password ?? "");
    const username = String(req.body.username ?? "").trim().toLowerCase().replace(/[^a-z0-9_.-]/g, "");
    const displayName = String(req.body.display_name ?? "").trim() || username;
    const bio = String(req.body.bio ?? "").trim();
    const avatarUrl = String(req.body.avatar_url ?? "").trim();

    if (!email || !email.includes("@")) {
      return res.status(400).json({ error: "Please provide a valid email address." });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters." });
    }
    if (username.length < 3) {
      return res.status(400).json({ error: "Username must be at least 3 characters." });
    }

    const emailExists = await pool.query("SELECT id FROM beyond_the_frame.users_auth WHERE email = $1", [email]);
    if (emailExists.rowCount > 0) {
      return res.status(400).json({ error: "An account with this email already exists." });
    }
    const userExists = await pool.query("SELECT id FROM beyond_the_frame.profiles WHERE username = $1", [username]);
    if (userExists.rowCount > 0) {
      return res.status(400).json({ error: "This username is already taken." });
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await pool.query(
      "INSERT INTO beyond_the_frame.users_auth (id, email, password_hash, created_at) VALUES ($1, $2, $3, $4)",
      [id, email, hashPassword(password), now]
    );
    await pool.query(
      `INSERT INTO beyond_the_frame.profiles (id, username, display_name, email, bio, avatar_url, location, is_private, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, '', false, $7, $7)`,
      [id, username, displayName, email, bio, avatarUrl, now]
    );
    await pool.query(
      "INSERT INTO beyond_the_frame.collections (id, user_id, name, description, is_private, created_at) VALUES ($1, $2, 'Saved Moments', 'Photographs that stayed with me.', false, $3)",
      [crypto.randomUUID(), id, now]
    );

    const token = setSessionCookie(res, id);
    const profRes = await pool.query("SELECT * FROM beyond_the_frame.profiles WHERE id = $1", [id]);
    res.status(201).json({ user: await rowToProfile(pool, profRes.rows[0], id), token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Registration failed." });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const pool = await ensureDb();
    const email = String(req.body.email ?? "").trim().toLowerCase();
    const password = String(req.body.password ?? "");
    const authRes = await pool.query(
      "SELECT id, password_hash FROM beyond_the_frame.users_auth WHERE email = $1",
      [email]
    );
    const row = authRes.rows[0];
    if (!row || !verifyPassword(password, row.password_hash)) {
      return res.status(401).json({ error: "Invalid email or password." });
    }
    const token = setSessionCookie(res, row.id);
    const profRes = await pool.query("SELECT * FROM beyond_the_frame.profiles WHERE id = $1", [row.id]);
    res.json({ user: await rowToProfile(pool, profRes.rows[0], row.id), token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Sign in failed." });
  }
});

app.post("/api/auth/logout", (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.post("/api/auth/forgot-password", async (req, res) => {
  try {
    const email = String(req.body.email ?? "").trim().toLowerCase();
    if (!email) return res.status(400).json({ error: "Email is required." });
    const pool = await ensureDb();
    const userRes = await pool.query("SELECT id FROM beyond_the_frame.users_auth WHERE email = $1", [email]);
    if (!userRes.rows[0]) {
      return res.json({
        ok: true,
        message: "If an account exists for that email, a password reset token has been generated.",
      });
    }
    const token = crypto.randomBytes(24).toString("hex");
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    await pool.query(
      "INSERT INTO beyond_the_frame.password_resets (id, user_id, token, expires_at, used, created_at) VALUES ($1, $2, $3, $4, false, $5)",
      [crypto.randomUUID(), userRes.rows[0].id, token, expiresAt, new Date().toISOString()]
    );
    res.json({
      ok: true,
      resetToken: token,
      message: "Password reset token generated. Use it within 30 minutes.",
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not process reset request." });
  }
});

app.put("/api/auth/forgot-password", async (req, res) => {
  try {
    const token = String(req.body.token ?? "").trim();
    const newPassword = String(req.body.newPassword ?? "");
    if (newPassword.length < 6) {
      return res.status(400).json({ error: "New password must be at least 6 characters." });
    }
    const pool = await ensureDb();
    const resetRes = await pool.query(
      "SELECT id, user_id, expires_at, used FROM beyond_the_frame.password_resets WHERE token = $1",
      [token]
    );
    const resetRow = resetRes.rows[0];
    if (!resetRow || resetRow.used || new Date(resetRow.expires_at).getTime() < Date.now()) {
      return res.status(400).json({ error: "Invalid or expired password reset token." });
    }
    await pool.query("UPDATE beyond_the_frame.users_auth SET password_hash = $1 WHERE id = $2", [
      hashPassword(newPassword),
      resetRow.user_id,
    ]);
    await pool.query("UPDATE beyond_the_frame.password_resets SET used = true WHERE id = $1", [resetRow.id]);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Password reset failed." });
  }
});

// Media upload & retrieval (persisted in PostgreSQL)
app.post("/api/upload", upload.single("file"), async (req, res) => {
  try {
    const uid = extractUserIdFromRequest(req);
    const bucket = req.body?.bucket === "avatars" ? "avatars" : "photographs";
    const allowRegistrationAvatar = bucket === "avatars" && req.body?.context === "register";
    if (!uid && !allowRegistrationAvatar) {
      return res.status(401).json({ error: "Please sign in to upload media." });
    }
    if (!req.file) {
      return res.status(400).json({ error: "No image file provided." });
    }
    if (!ALLOWED_MIMES.has(req.file.mimetype)) {
      return res.status(400).json({ error: "Unsupported format. Please upload JPG, PNG, WebP, or AVIF." });
    }

    const ext = req.file.mimetype.split("/")[1].replace("jpeg", "jpg");
    const filename = `${uid ?? "guest"}-${crypto.randomUUID()}.${ext}`;
    const pool = await ensureDb();
    await pool.query(
      `INSERT INTO beyond_the_frame.media_files (id, bucket, filename, content_type, data)
       VALUES ($1, $2, $3, $4, $5)`,
      [crypto.randomUUID(), bucket, filename, req.file.mimetype, req.file.buffer]
    );
    res.json({ url: `/api/media/${bucket}/${filename}` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Image upload failed." });
  }
});

app.get("/api/media/:bucket/:filename", async (req, res) => {
  try {
    const { bucket, filename } = req.params;
    if (bucket !== "photographs" && bucket !== "avatars") {
      return res.status(400).json({ error: "Invalid bucket" });
    }
    const pool = await ensureDb();
    const mediaRes = await pool.query(
      "SELECT content_type, data FROM beyond_the_frame.media_files WHERE bucket = $1 AND filename = $2",
      [bucket, path.basename(filename)]
    );
    const row = mediaRes.rows[0];
    if (!row) return res.status(404).json({ error: "Not found" });
    res.setHeader("Content-Type", row.content_type);
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.send(row.data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not load media" });
  }
});

// Photographs
app.get("/api/photographs", async (req, res) => {
  try {
    const pool = await ensureDb();
    const viewerId = extractUserIdFromRequest(req);
    const category = String(req.query.category ?? "All");
    const search = String(req.query.search ?? "");
    const sort = req.query.sort === "trending" ? "trending" : "latest";
    const featuredOnly = req.query.featured === "true";
    const authorId = req.query.authorId ? String(req.query.authorId) : null;
    const limit = req.query.limit ? Number(req.query.limit) : null;

    const conditions = ["p.moderation_status <> 'hidden'"];
    const params = [];
    let idx = 1;

    if (category && category !== "All") {
      conditions.push(`p.category = $${idx++}`);
      params.push(category);
    }
    if (authorId) {
      conditions.push(`p.user_id = $${idx++}`);
      params.push(authorId);
    }
    if (featuredOnly) conditions.push("p.is_featured = true");
    if (search.trim()) {
      const q = `%${search.trim()}%`;
      conditions.push(
        `(p.title ILIKE $${idx} OR p.description ILIKE $${idx} OR p.capture_prompt ILIKE $${idx} OR p.location ILIKE $${idx} OR pr.username ILIKE $${idx} OR pr.display_name ILIKE $${idx})`
      );
      params.push(q);
      idx++;
    }
    if (viewerId) {
      conditions.push(`(
        p.visibility = 'public' OR p.user_id = $${idx}
        OR (p.visibility = 'followers' AND EXISTS (SELECT 1 FROM beyond_the_frame.follows f WHERE f.following_id = p.user_id AND f.follower_id = $${idx}))
      )`);
      params.push(viewerId);
      idx++;
    } else {
      conditions.push("p.visibility = 'public'");
    }

    const orderBy =
      sort === "trending"
        ? "(p.interpretations_count * 3 + p.likes_count * 2 + p.saves_count * 2) DESC, p.created_at DESC"
        : "p.created_at DESC";
    const limitClause = limit ? `LIMIT ${limit}` : "";

    const rows = await pool.query(
      `SELECT p.* FROM beyond_the_frame.photographs p
       JOIN beyond_the_frame.profiles pr ON pr.id = p.user_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY ${orderBy} ${limitClause}`,
      params
    );
    const photographs = await Promise.all(rows.rows.map((r) => hydratePhotograph(pool, r, viewerId)));
    res.json({ photographs });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load photographs." });
  }
});

app.post("/api/photographs", async (req, res) => {
  try {
    const uid = extractUserIdFromRequest(req);
    if (!uid) return res.status(401).json({ error: "Please sign in to share a photograph." });

    const { title, description, image_url, aspect_ratio, category, location, date_captured, capture_prompt, personal_meaning, visibility } = req.body;
    if (!PHOTO_CATEGORIES.includes(category)) {
      return res.status(400).json({ error: "Please choose a valid category." });
    }
    if (!String(title ?? "").trim()) return res.status(400).json({ error: "Photograph title is required." });
    if (!String(image_url ?? "").trim()) return res.status(400).json({ error: "Please upload an image." });
    if (!String(capture_prompt ?? "").trim()) {
      return res.status(400).json({ error: "Please share what made you capture this photograph." });
    }

    const pool = await ensureDb();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await pool.query(
      `INSERT INTO beyond_the_frame.photographs (
        id, user_id, title, description, image_url, aspect_ratio, category,
        location, date_captured, capture_prompt, personal_meaning, meaning_revealed,
        visibility, is_featured, moderation_status, likes_count, interpretations_count, saves_count,
        created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, false, $12, false, 'approved', 0, 0, 0, $13, $13)`,
      [
        id,
        uid,
        String(title).trim(),
        String(description ?? "").trim(),
        String(image_url).trim(),
        aspect_ratio || "4/5",
        category,
        String(location ?? "").trim(),
        date_captured || null,
        String(capture_prompt).trim(),
        String(personal_meaning ?? "").trim(),
        visibility === "followers" || visibility === "private" ? visibility : "public",
        now,
      ]
    );
    const created = await pool.query("SELECT * FROM beyond_the_frame.photographs WHERE id = $1", [id]);
    res.status(201).json({ photograph: await hydratePhotograph(pool, created.rows[0], uid) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to publish photograph." });
  }
});

app.get("/api/photographs/:id", async (req, res) => {
  try {
    const pool = await ensureDb();
    const viewerId = extractUserIdFromRequest(req);
    const pRes = await pool.query(
      "SELECT * FROM beyond_the_frame.photographs WHERE id = $1 AND moderation_status <> 'hidden'",
      [req.params.id]
    );
    const row = pRes.rows[0];
    if (!row) return res.status(404).json({ error: "Photograph not found." });

    if (row.visibility === "private" && viewerId !== row.user_id) {
      return res.status(404).json({ error: "Photograph not found." });
    }
    if (row.visibility === "followers" && viewerId !== row.user_id) {
      if (!viewerId) return res.status(404).json({ error: "Photograph not found." });
      const f = await pool.query(
        "SELECT 1 FROM beyond_the_frame.follows WHERE following_id = $1 AND follower_id = $2",
        [row.user_id, viewerId]
      );
      if (f.rowCount === 0) return res.status(404).json({ error: "Photograph not found." });
    }

    const photograph = await hydratePhotograph(pool, row, viewerId);
    const interpRows = await pool.query(
      "SELECT * FROM beyond_the_frame.interpretations WHERE photograph_id = $1 AND moderation_status <> 'hidden' ORDER BY created_at DESC",
      [req.params.id]
    );
    const interpretations = await Promise.all(
      interpRows.rows.map(async (i) => {
        const [aRes, cRes] = await Promise.all([
          pool.query("SELECT * FROM beyond_the_frame.profiles WHERE id = $1", [i.user_id]),
          pool.query(
            "SELECT * FROM beyond_the_frame.comments WHERE interpretation_id = $1 ORDER BY created_at ASC",
            [i.id]
          ),
        ]);
        const comments = await Promise.all(
          cRes.rows.map(async (c) => {
            const ca = await pool.query("SELECT * FROM beyond_the_frame.profiles WHERE id = $1", [c.user_id]);
            return {
              ...c,
              created_at: new Date(c.created_at).toISOString(),
              author: ca.rows[0] ? await rowToProfile(pool, ca.rows[0], viewerId) : undefined,
            };
          })
        );
        return {
          ...i,
          created_at: new Date(i.created_at).toISOString(),
          updated_at: new Date(i.updated_at).toISOString(),
          author: aRes.rows[0] ? await rowToProfile(pool, aRes.rows[0], viewerId) : undefined,
          comments,
        };
      })
    );

    res.json({ photograph, interpretations });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load photograph." });
  }
});

app.patch("/api/photographs/:id", async (req, res) => {
  try {
    const uid = extractUserIdFromRequest(req);
    if (!uid) return res.status(401).json({ error: "Authentication required." });
    const pool = await ensureDb();
    const exRes = await pool.query("SELECT * FROM beyond_the_frame.photographs WHERE id = $1", [req.params.id]);
    const existing = exRes.rows[0];
    if (!existing) return res.status(404).json({ error: "Photograph not found." });
    if (existing.user_id !== uid) {
      return res.status(403).json({ error: "You can only edit your own photographs." });
    }

    const now = new Date().toISOString();
    const wasRevealed = Boolean(existing.meaning_revealed);
    const nextRevealed =
      typeof req.body.meaning_revealed === "boolean" ? req.body.meaning_revealed : wasRevealed;

    await pool.query(
      `UPDATE beyond_the_frame.photographs SET
        title = $1, description = $2, category = $3, location = $4, date_captured = $5,
        capture_prompt = $6, personal_meaning = $7, meaning_revealed = $8, visibility = $9, updated_at = $10
       WHERE id = $11 AND user_id = $12`,
      [
        String(req.body.title ?? existing.title).trim(),
        String(req.body.description ?? existing.description ?? "").trim(),
        req.body.category ?? existing.category,
        String(req.body.location ?? existing.location ?? "").trim(),
        req.body.date_captured !== undefined ? req.body.date_captured : existing.date_captured,
        String(req.body.capture_prompt ?? existing.capture_prompt).trim(),
        String(req.body.personal_meaning ?? existing.personal_meaning ?? "").trim(),
        nextRevealed,
        req.body.visibility ?? existing.visibility,
        now,
        req.params.id,
        uid,
      ]
    );

    if (!wasRevealed && nextRevealed) {
      const actorRes = await pool.query("SELECT username FROM beyond_the_frame.profiles WHERE id = $1", [uid]);
      const interps = await pool.query(
        "SELECT DISTINCT user_id FROM beyond_the_frame.interpretations WHERE photograph_id = $1 AND user_id <> $2",
        [req.params.id, uid]
      );
      const title = String(req.body.title ?? existing.title).trim();
      for (const row of interps.rows) {
        await pool.query(
          `INSERT INTO beyond_the_frame.notifications (id, recipient_id, actor_id, type, photograph_id, interpretation_id, message, is_read, created_at)
           VALUES ($1, $2, $3, 'meaning_revealed', $4, NULL, $5, false, $6)`,
          [crypto.randomUUID(), row.user_id, uid, req.params.id, `${actorRes.rows[0]?.username} revealed their personal meaning for "${title}"`, now]
        );
      }
    }

    const updated = await pool.query("SELECT * FROM beyond_the_frame.photographs WHERE id = $1", [req.params.id]);
    res.json({ photograph: await hydratePhotograph(pool, updated.rows[0], uid) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to update photograph." });
  }
});

app.delete("/api/photographs/:id", async (req, res) => {
  try {
    const uid = extractUserIdFromRequest(req);
    if (!uid) return res.status(401).json({ error: "Authentication required." });
    const pool = await ensureDb();
    const exRes = await pool.query("SELECT user_id FROM beyond_the_frame.photographs WHERE id = $1", [req.params.id]);
    if (!exRes.rows[0]) return res.status(404).json({ error: "Photograph not found." });
    if (exRes.rows[0].user_id !== uid) {
      return res.status(403).json({ error: "You can only delete your own photographs." });
    }
    await pool.query("DELETE FROM beyond_the_frame.photographs WHERE id = $1 AND user_id = $2", [req.params.id, uid]);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to delete photograph." });
  }
});

app.post("/api/photographs/:id/like", async (req, res) => {
  try {
    const uid = extractUserIdFromRequest(req);
    if (!uid) return res.status(401).json({ error: "Please sign in to resonate with photographs." });
    const pool = await ensureDb();
    const pRes = await pool.query("SELECT id, user_id, title FROM beyond_the_frame.photographs WHERE id = $1", [req.params.id]);
    const photo = pRes.rows[0];
    if (!photo) return res.status(404).json({ error: "Photograph not found." });

    const ex = await pool.query(
      "SELECT id FROM beyond_the_frame.likes WHERE photograph_id = $1 AND user_id = $2",
      [req.params.id, uid]
    );
    let liked = false;
    if (ex.rows[0]) {
      await pool.query("DELETE FROM beyond_the_frame.likes WHERE id = $1", [ex.rows[0].id]);
    } else {
      const now = new Date().toISOString();
      await pool.query(
        "INSERT INTO beyond_the_frame.likes (id, photograph_id, user_id, created_at) VALUES ($1, $2, $3, $4)",
        [crypto.randomUUID(), req.params.id, uid, now]
      );
      liked = true;
      if (photo.user_id !== uid) {
        const actorRes = await pool.query("SELECT username FROM beyond_the_frame.profiles WHERE id = $1", [uid]);
        await pool.query(
          `INSERT INTO beyond_the_frame.notifications (id, recipient_id, actor_id, type, photograph_id, interpretation_id, message, is_read, created_at)
           VALUES ($1, $2, $3, 'like', $4, NULL, $5, false, $6)`,
          [crypto.randomUUID(), photo.user_id, uid, photo.id, `${actorRes.rows[0]?.username} resonated with "${photo.title}"`, now]
        );
      }
    }
    await pool.query(
      "UPDATE beyond_the_frame.photographs SET likes_count = (SELECT COUNT(*) FROM beyond_the_frame.likes WHERE photograph_id = $1) WHERE id = $1",
      [req.params.id]
    );
    const countRes = await pool.query("SELECT likes_count FROM beyond_the_frame.photographs WHERE id = $1", [req.params.id]);
    res.json({ liked, likes_count: Number(countRes.rows[0]?.likes_count ?? 0) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not update like." });
  }
});

app.post("/api/photographs/:id/save", async (req, res) => {
  try {
    const uid = extractUserIdFromRequest(req);
    if (!uid) return res.status(401).json({ error: "Please sign in to save photographs." });
    const pool = await ensureDb();
    const pRes = await pool.query("SELECT id, user_id, title FROM beyond_the_frame.photographs WHERE id = $1", [req.params.id]);
    const photo = pRes.rows[0];
    if (!photo) return res.status(404).json({ error: "Photograph not found." });

    let collectionId = req.body?.collection_id;
    if (!collectionId) {
      const colRes = await pool.query(
        "SELECT id FROM beyond_the_frame.collections WHERE user_id = $1 ORDER BY created_at ASC LIMIT 1",
        [uid]
      );
      collectionId = colRes.rows[0]?.id;
      if (!collectionId) {
        collectionId = crypto.randomUUID();
        await pool.query(
          "INSERT INTO beyond_the_frame.collections (id, user_id, name, description, is_private, created_at) VALUES ($1, $2, 'Saved Moments', 'Photographs that stayed with me.', false, $3)",
          [collectionId, uid, new Date().toISOString()]
        );
      }
    }

    const ex = await pool.query(
      "SELECT id FROM beyond_the_frame.collection_items WHERE collection_id = $1 AND photograph_id = $2",
      [collectionId, req.params.id]
    );
    let saved = false;
    if (ex.rows[0]) {
      await pool.query("DELETE FROM beyond_the_frame.collection_items WHERE id = $1", [ex.rows[0].id]);
    } else {
      const now = new Date().toISOString();
      await pool.query(
        "INSERT INTO beyond_the_frame.collection_items (id, collection_id, photograph_id, user_id, created_at) VALUES ($1, $2, $3, $4, $5)",
        [crypto.randomUUID(), collectionId, req.params.id, uid, now]
      );
      saved = true;
    }
    await pool.query(
      "UPDATE beyond_the_frame.photographs SET saves_count = (SELECT COUNT(DISTINCT user_id) FROM beyond_the_frame.collection_items WHERE photograph_id = $1) WHERE id = $1",
      [req.params.id]
    );
    const countRes = await pool.query("SELECT saves_count FROM beyond_the_frame.photographs WHERE id = $1", [req.params.id]);
    res.json({ saved, saves_count: Number(countRes.rows[0]?.saves_count ?? 0), collection_id: collectionId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not save photograph." });
  }
});

app.post("/api/photographs/:id/interpretations", async (req, res) => {
  try {
    const uid = extractUserIdFromRequest(req);
    if (!uid) return res.status(401).json({ error: "Please sign in to share your interpretation." });
    const content = String(req.body.content ?? "").trim();
    const emotion = String(req.body.emotion ?? "Contemplation").trim() || "Contemplation";
    if (content.length < 3) {
      return res.status(400).json({ error: "Please share at least a brief sentence about what you see." });
    }
    const pool = await ensureDb();
    const pRes = await pool.query("SELECT id, user_id, title FROM beyond_the_frame.photographs WHERE id = $1", [req.params.id]);
    const photo = pRes.rows[0];
    if (!photo) return res.status(404).json({ error: "Photograph not found." });

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await pool.query(
      `INSERT INTO beyond_the_frame.interpretations (id, photograph_id, user_id, content, emotion, moderation_status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'approved', $6, $6)`,
      [id, req.params.id, uid, content, emotion, now]
    );
    await pool.query(
      "UPDATE beyond_the_frame.photographs SET interpretations_count = (SELECT COUNT(*) FROM beyond_the_frame.interpretations WHERE photograph_id = $1 AND moderation_status <> 'hidden') WHERE id = $1",
      [req.params.id]
    );
    if (photo.user_id !== uid) {
      const actorRes = await pool.query("SELECT username FROM beyond_the_frame.profiles WHERE id = $1", [uid]);
      await pool.query(
        `INSERT INTO beyond_the_frame.notifications (id, recipient_id, actor_id, type, photograph_id, interpretation_id, message, is_read, created_at)
         VALUES ($1, $2, $3, 'interpretation', $4, $5, $6, false, $7)`,
        [crypto.randomUUID(), photo.user_id, uid, photo.id, id, `${actorRes.rows[0]?.username} shared a ${emotion} perspective on "${photo.title}"`, now]
      );
    }

    const authorRes = await pool.query("SELECT * FROM beyond_the_frame.profiles WHERE id = $1", [uid]);
    res.status(201).json({
      interpretation: {
        id,
        photograph_id: req.params.id,
        user_id: uid,
        content,
        emotion,
        moderation_status: "approved",
        created_at: now,
        updated_at: now,
        author: await rowToProfile(pool, authorRes.rows[0], uid),
        comments: [],
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to submit interpretation." });
  }
});

app.delete("/api/interpretations/:id", async (req, res) => {
  try {
    const uid = extractUserIdFromRequest(req);
    if (!uid) return res.status(401).json({ error: "Authentication required." });
    const pool = await ensureDb();
    const ex = await pool.query(
      "SELECT user_id, photograph_id FROM beyond_the_frame.interpretations WHERE id = $1",
      [req.params.id]
    );
    if (!ex.rows[0]) return res.status(404).json({ error: "Interpretation not found." });
    if (ex.rows[0].user_id !== uid) {
      return res.status(403).json({ error: "You can only delete your own interpretations." });
    }
    await pool.query("DELETE FROM beyond_the_frame.interpretations WHERE id = $1 AND user_id = $2", [req.params.id, uid]);
    await pool.query(
      "UPDATE beyond_the_frame.photographs SET interpretations_count = (SELECT COUNT(*) FROM beyond_the_frame.interpretations WHERE photograph_id = $1 AND moderation_status <> 'hidden') WHERE id = $1",
      [ex.rows[0].photograph_id]
    );
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to delete interpretation." });
  }
});

app.post("/api/comments", async (req, res) => {
  try {
    const uid = extractUserIdFromRequest(req);
    if (!uid) return res.status(401).json({ error: "Please sign in to reply." });
    const content = String(req.body.content ?? "").trim();
    const photographId = String(req.body.photograph_id ?? "");
    const interpretationId = req.body.interpretation_id ? String(req.body.interpretation_id) : null;
    if (!content) return res.status(400).json({ error: "Comment cannot be empty." });

    const pool = await ensureDb();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await pool.query(
      "INSERT INTO beyond_the_frame.comments (id, photograph_id, interpretation_id, user_id, content, created_at) VALUES ($1, $2, $3, $4, $5, $6)",
      [id, photographId, interpretationId, uid, content, now]
    );
    const authorRes = await pool.query("SELECT * FROM beyond_the_frame.profiles WHERE id = $1", [uid]);
    res.status(201).json({
      comment: {
        id,
        photograph_id: photographId,
        interpretation_id: interpretationId,
        user_id: uid,
        content,
        created_at: now,
        author: await rowToProfile(pool, authorRes.rows[0], uid),
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to post comment." });
  }
});

app.patch("/api/profiles/me", async (req, res) => {
  try {
    const uid = extractUserIdFromRequest(req);
    if (!uid) return res.status(401).json({ error: "Authentication required." });
    const pool = await ensureDb();
    const curRes = await pool.query("SELECT * FROM beyond_the_frame.profiles WHERE id = $1", [uid]);
    const current = curRes.rows[0];
    if (!current) return res.status(404).json({ error: "Profile not found." });

    let nextUsername = current.username;
    if (req.body.username !== undefined) {
      const cleaned = String(req.body.username).trim().toLowerCase().replace(/[^a-z0-9_.-]/g, "");
      if (cleaned.length < 3) return res.status(400).json({ error: "Username must be at least 3 characters." });
      const clash = await pool.query(
        "SELECT id FROM beyond_the_frame.profiles WHERE username = $1 AND id <> $2",
        [cleaned, uid]
      );
      if (clash.rowCount > 0) return res.status(400).json({ error: "Username is already taken." });
      nextUsername = cleaned;
    }

    await pool.query(
      `UPDATE beyond_the_frame.profiles SET username = $1, display_name = $2, bio = $3, location = $4, avatar_url = $5, is_private = $6, updated_at = $7 WHERE id = $8`,
      [
        nextUsername,
        String(req.body.display_name ?? current.display_name).trim() || nextUsername,
        String(req.body.bio ?? current.bio ?? "").trim(),
        String(req.body.location ?? current.location ?? "").trim(),
        req.body.avatar_url !== undefined ? String(req.body.avatar_url).trim() : current.avatar_url,
        typeof req.body.is_private === "boolean" ? req.body.is_private : current.is_private,
        new Date().toISOString(),
        uid,
      ]
    );
    const updated = await pool.query("SELECT * FROM beyond_the_frame.profiles WHERE id = $1", [uid]);
    res.json({ profile: await rowToProfile(pool, updated.rows[0], uid) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to update profile." });
  }
});

async function getUserBundleData(pool, targetUserId, viewerId) {
  const [photosRes, interpRes, savedRes, followersRes, followingRes] = await Promise.all([
    pool.query(
      "SELECT * FROM beyond_the_frame.photographs WHERE user_id = $1 AND moderation_status <> 'hidden' ORDER BY created_at DESC",
      [targetUserId]
    ),
    pool.query(
      `SELECT i.*, p.title AS photo_title, p.image_url AS photo_image_url, p.category AS photo_category, pr.username AS photo_author_username
       FROM beyond_the_frame.interpretations i
       JOIN beyond_the_frame.photographs p ON p.id = i.photograph_id
       JOIN beyond_the_frame.profiles pr ON pr.id = p.user_id
       WHERE i.user_id = $1 AND i.moderation_status <> 'hidden' AND p.moderation_status <> 'hidden'
       ORDER BY i.created_at DESC`,
      [targetUserId]
    ),
    pool.query(
      `SELECT DISTINCT ON (p.id) p.*
       FROM beyond_the_frame.collection_items ci
       JOIN beyond_the_frame.photographs p ON p.id = ci.photograph_id
       WHERE ci.user_id = $1 AND p.moderation_status <> 'hidden'
       ORDER BY p.id, ci.created_at DESC`,
      [targetUserId]
    ),
    pool.query(
      `SELECT pr.* FROM beyond_the_frame.follows f JOIN beyond_the_frame.profiles pr ON pr.id = f.follower_id
       WHERE f.following_id = $1 ORDER BY f.created_at DESC`,
      [targetUserId]
    ),
    pool.query(
      `SELECT pr.* FROM beyond_the_frame.follows f JOIN beyond_the_frame.profiles pr ON pr.id = f.following_id
       WHERE f.follower_id = $1 ORDER BY f.created_at DESC`,
      [targetUserId]
    ),
  ]);

  const [photographs, saved, followers, following] = await Promise.all([
    Promise.all(photosRes.rows.map((r) => hydratePhotograph(pool, r, viewerId))),
    Promise.all(savedRes.rows.map((r) => hydratePhotograph(pool, r, viewerId))),
    Promise.all(followersRes.rows.map((r) => rowToProfile(pool, r, viewerId))),
    Promise.all(followingRes.rows.map((r) => rowToProfile(pool, r, viewerId))),
  ]);

  const interpretations = interpRes.rows.map((row) => ({
    id: String(row.id),
    photograph_id: String(row.photograph_id),
    user_id: String(row.user_id),
    content: String(row.content),
    emotion: String(row.emotion),
    moderation_status: String(row.moderation_status),
    created_at: new Date(row.created_at).toISOString(),
    updated_at: new Date(row.updated_at).toISOString(),
    photograph: {
      id: String(row.photograph_id),
      title: String(row.photo_title),
      image_url: String(row.photo_image_url),
      category: String(row.photo_category),
      author_username: String(row.photo_author_username),
    },
  }));

  return { photographs, interpretations, saved, followers, following };
}

app.get("/api/profiles/:username", async (req, res) => {
  try {
    const pool = await ensureDb();
    const viewerId = extractUserIdFromRequest(req);
    const pRes = await pool.query(
      "SELECT * FROM beyond_the_frame.profiles WHERE LOWER(username) = LOWER($1)",
      [req.params.username]
    );
    if (!pRes.rows[0]) return res.status(404).json({ error: "Photographer not found." });
    const profile = await rowToProfile(pool, pRes.rows[0], viewerId);
    const hidePrivate = profile.is_private && viewerId !== profile.id;
    if (hidePrivate) {
      return res.json({
        profile: { ...profile, bio: "This photographer's profile is set to private." },
        photographs: [],
        interpretations: [],
        saved: [],
        followers: [],
        following: [],
      });
    }
    const bundle = await getUserBundleData(pool, profile.id, viewerId);
    res.json({ profile, ...bundle });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load profile." });
  }
});

app.get("/api/dashboard", async (req, res) => {
  try {
    const uid = extractUserIdFromRequest(req);
    if (!uid) return res.status(401).json({ error: "Authentication required." });
    const pool = await ensureDb();
    const [bundle, colRes, notifRes] = await Promise.all([
      getUserBundleData(pool, uid, uid),
      pool.query(
        "SELECT c.*, (SELECT COUNT(*) FROM beyond_the_frame.collection_items ci WHERE ci.collection_id = c.id) AS items_count FROM beyond_the_frame.collections c WHERE c.user_id = $1 ORDER BY c.created_at ASC",
        [uid]
      ),
      pool.query(
        "SELECT * FROM beyond_the_frame.notifications WHERE recipient_id = $1 ORDER BY created_at DESC LIMIT 40",
        [uid]
      ),
    ]);
    const notifications = await Promise.all(
      notifRes.rows.map(async (r) => {
        const [aRes, phRes] = await Promise.all([
          pool.query("SELECT * FROM beyond_the_frame.profiles WHERE id = $1", [String(r.actor_id)]),
          r.photograph_id
            ? pool.query("SELECT id, title, image_url FROM beyond_the_frame.photographs WHERE id = $1", [
                String(r.photograph_id),
              ])
            : Promise.resolve({ rows: [] }),
        ]);
        return {
          ...r,
          created_at: new Date(r.created_at).toISOString(),
          actor: aRes.rows[0] ? await rowToProfile(pool, aRes.rows[0], uid) : undefined,
          photograph: phRes.rows[0] ?? null,
        };
      })
    );
    res.json({
      photos: bundle.photographs,
      interpretations: bundle.interpretations,
      saved: bundle.saved,
      collections: colRes.rows,
      followers: bundle.followers,
      following: bundle.following,
      notifications,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load dashboard." });
  }
});

app.post("/api/profiles/:username/follow", async (req, res) => {
  try {
    const uid = extractUserIdFromRequest(req);
    if (!uid) return res.status(401).json({ error: "Please sign in to follow photographers." });
    const pool = await ensureDb();
    const tRes = await pool.query(
      "SELECT id FROM beyond_the_frame.profiles WHERE LOWER(username) = LOWER($1)",
      [req.params.username]
    );
    if (!tRes.rows[0]) return res.status(404).json({ error: "Photographer not found." });
    const targetId = tRes.rows[0].id;
    if (targetId === uid) return res.status(400).json({ error: "You cannot follow yourself." });

    const ex = await pool.query(
      "SELECT id FROM beyond_the_frame.follows WHERE follower_id = $1 AND following_id = $2",
      [uid, targetId]
    );
    let following = false;
    if (ex.rows[0]) {
      await pool.query("DELETE FROM beyond_the_frame.follows WHERE id = $1", [ex.rows[0].id]);
    } else {
      await pool.query(
        "INSERT INTO beyond_the_frame.follows (id, follower_id, following_id, created_at) VALUES ($1, $2, $3, $4)",
        [crypto.randomUUID(), uid, targetId, new Date().toISOString()]
      );
      following = true;
    }
    const countRes = await pool.query(
      "SELECT COUNT(*) AS c FROM beyond_the_frame.follows WHERE following_id = $1",
      [targetId]
    );
    res.json({ following, followers_count: Number(countRes.rows[0]?.c ?? 0) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not update follow status." });
  }
});

app.get("/api/collections", async (req, res) => {
  try {
    const uid = extractUserIdFromRequest(req);
    if (!uid) return res.json({ collections: [] });
    const pool = await ensureDb();
    const r = await pool.query(
      "SELECT c.*, (SELECT COUNT(*) FROM beyond_the_frame.collection_items ci WHERE ci.collection_id = c.id) AS items_count FROM beyond_the_frame.collections c WHERE c.user_id = $1 ORDER BY c.created_at ASC",
      [uid]
    );
    res.json({ collections: r.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load collections." });
  }
});

app.post("/api/collections", async (req, res) => {
  try {
    const uid = extractUserIdFromRequest(req);
    if (!uid) return res.status(401).json({ error: "Authentication required." });
    const name = String(req.body.name ?? "").trim();
    if (!name) return res.status(400).json({ error: "Collection name is required." });
    const pool = await ensureDb();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await pool.query(
      "INSERT INTO beyond_the_frame.collections (id, user_id, name, description, is_private, created_at) VALUES ($1, $2, $3, $4, $5, $6)",
      [id, uid, name, String(req.body.description ?? "").trim(), Boolean(req.body.is_private), now]
    );
    res.status(201).json({
      collection: { id, user_id: uid, name, description: String(req.body.description ?? ""), is_private: Boolean(req.body.is_private), created_at: now, items_count: 0 },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to create collection." });
  }
});

app.get("/api/notifications", async (req, res) => {
  try {
    const uid = extractUserIdFromRequest(req);
    if (!uid) return res.json({ notifications: [], unread_count: 0 });
    const pool = await ensureDb();
    const r = await pool.query(
      "SELECT * FROM beyond_the_frame.notifications WHERE recipient_id = $1 ORDER BY created_at DESC LIMIT 40",
      [uid]
    );
    const notifications = await Promise.all(
      r.rows.map(async (n) => {
        const [aRes, phRes] = await Promise.all([
          pool.query("SELECT * FROM beyond_the_frame.profiles WHERE id = $1", [String(n.actor_id)]),
          n.photograph_id
            ? pool.query("SELECT id, title, image_url FROM beyond_the_frame.photographs WHERE id = $1", [
                String(n.photograph_id),
              ])
            : Promise.resolve({ rows: [] }),
        ]);
        return {
          ...n,
          created_at: new Date(n.created_at).toISOString(),
          actor: aRes.rows[0] ? await rowToProfile(pool, aRes.rows[0], uid) : undefined,
          photograph: phRes.rows[0] ?? null,
        };
      })
    );
    const unread_count = notifications.filter((n) => !n.is_read).length;
    res.json({ notifications, unread_count });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load notifications." });
  }
});

app.patch("/api/notifications", async (req, res) => {
  try {
    const uid = extractUserIdFromRequest(req);
    if (!uid) return res.status(401).json({ error: "Authentication required." });
    const pool = await ensureDb();
    if (req.body?.id) {
      await pool.query("UPDATE beyond_the_frame.notifications SET is_read = true WHERE id = $1 AND recipient_id = $2", [
        req.body.id,
        uid,
      ]);
    } else {
      await pool.query("UPDATE beyond_the_frame.notifications SET is_read = true WHERE recipient_id = $1", [uid]);
    }
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to update notifications." });
  }
});

app.post("/api/reports", async (req, res) => {
  try {
    const uid = extractUserIdFromRequest(req);
    if (!uid) return res.status(401).json({ error: "Please sign in to submit a report." });
    const pool = await ensureDb();
    await pool.query(
      "INSERT INTO beyond_the_frame.reports (id, reporter_id, target_type, target_id, reason, details, status, created_at) VALUES ($1, $2, $3, $4, $5, $6, 'open', $7)",
      [
        crypto.randomUUID(),
        uid,
        String(req.body.target_type),
        String(req.body.target_id),
        String(req.body.reason ?? ""),
        String(req.body.details ?? ""),
        new Date().toISOString(),
      ]
    );
    res.json({ ok: true, message: "Thank you. Our community moderators will review this." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not submit report." });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`BEYOND THE FRAME backend API listening on port ${PORT}`);
});
