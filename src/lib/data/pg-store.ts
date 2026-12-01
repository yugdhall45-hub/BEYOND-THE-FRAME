import crypto from "node:crypto";
import { ensurePgReady } from "@/lib/pg-db";
import {
  clearLocalSessionCookie,
  getLocalSessionUserId,
  hashPassword,
  setLocalSessionCookie,
  verifyPassword,
} from "@/lib/local-auth";
import type {
  Collection,
  CommentItem,
  Interpretation,
  NotificationItem,
  Photograph,
  Profile,
  Visibility,
} from "@/lib/types";
import type { PhotoCategory } from "@/lib/constants";

async function rowToProfile(row: Record<string, unknown>, viewerId?: string | null): Promise<Profile> {
  const pool = await ensurePgReady();
  const id = String(row.id);

  const [f1, f2, f3, f4] = await Promise.all([
    pool.query<{ c: string }>("SELECT COUNT(*) AS c FROM beyond_the_frame.follows WHERE following_id = $1", [id]),
    pool.query<{ c: string }>("SELECT COUNT(*) AS c FROM beyond_the_frame.follows WHERE follower_id = $1", [id]),
    pool.query<{ c: string }>(
      "SELECT COUNT(*) AS c FROM beyond_the_frame.photographs WHERE user_id = $1 AND moderation_status <> 'hidden'",
      [id]
    ),
    pool.query<{ c: string }>(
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
    isFollowing = fRes.rowCount! > 0;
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
    created_at: new Date(String(row.created_at)).toISOString(),
    updated_at: row.updated_at ? new Date(String(row.updated_at)).toISOString() : undefined,
    followers_count: Number(f1.rows[0]?.c ?? 0),
    following_count: Number(f2.rows[0]?.c ?? 0),
    photographs_count: Number(f3.rows[0]?.c ?? 0),
    interpretations_count: Number(f4.rows[0]?.c ?? 0),
    is_following: isFollowing,
  };
}

async function hydratePhotograph(
  row: Record<string, unknown>,
  viewerId?: string | null
): Promise<Photograph> {
  const pool = await ensurePgReady();
  const id = String(row.id);
  const userId = String(row.user_id);

  const authorRes = await pool.query(
    "SELECT id, username, display_name, bio, avatar_url, location, is_private, created_at FROM beyond_the_frame.profiles WHERE id = $1",
    [userId]
  );

  let viewerHasLiked = false;
  let viewerHasSaved = false;
  let viewerSavedCollectionIds: string[] = [];
  let viewerHasInterpreted = false;

  if (viewerId) {
    const [likeR, saveR, interpR] = await Promise.all([
      pool.query(
        "SELECT 1 FROM beyond_the_frame.likes WHERE photograph_id = $1 AND user_id = $2",
        [id, viewerId]
      ),
      pool.query<{ collection_id: string }>(
        "SELECT collection_id FROM beyond_the_frame.collection_items WHERE photograph_id = $1 AND user_id = $2",
        [id, viewerId]
      ),
      pool.query(
        "SELECT 1 FROM beyond_the_frame.interpretations WHERE photograph_id = $1 AND user_id = $2",
        [id, viewerId]
      ),
    ]);
    viewerHasLiked = (likeR.rowCount ?? 0) > 0;
    viewerSavedCollectionIds = saveR.rows.map((r) => r.collection_id);
    viewerHasSaved = viewerSavedCollectionIds.length > 0;
    viewerHasInterpreted = (interpR.rowCount ?? 0) > 0;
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
    category: String(row.category) as PhotoCategory,
    location: String(row.location ?? ""),
    date_captured: row.date_captured ? String(row.date_captured) : null,
    capture_prompt: String(row.capture_prompt ?? ""),
    personal_meaning: meaningRevealed || isOwner ? rawMeaning : "",
    meaning_revealed: meaningRevealed,
    visibility: String(row.visibility ?? "public") as Visibility,
    is_featured: Boolean(row.is_featured),
    moderation_status: String(row.moderation_status ?? "approved") as Photograph["moderation_status"],
    likes_count: Number(row.likes_count ?? 0),
    interpretations_count: Number(row.interpretations_count ?? 0),
    saves_count: Number(row.saves_count ?? 0),
    created_at: new Date(String(row.created_at)).toISOString(),
    updated_at: new Date(String(row.updated_at)).toISOString(),
    author: authorRes.rows[0] ? await rowToProfile(authorRes.rows[0], viewerId) : undefined,
    viewer_has_liked: viewerHasLiked,
    viewer_has_saved: viewerHasSaved,
    viewer_saved_collection_ids: viewerSavedCollectionIds,
    viewer_has_interpreted: viewerHasInterpreted,
  };
}

export async function pgGetCurrentUser(): Promise<Profile | null> {
  const userId = await getLocalSessionUserId();
  if (!userId) return null;
  const pool = await ensurePgReady();
  const res = await pool.query("SELECT * FROM beyond_the_frame.profiles WHERE id = $1", [userId]);
  return res.rows[0] ? rowToProfile(res.rows[0], userId) : null;
}

export async function pgRegisterUser(input: {
  email: string;
  password: string;
  username: string;
  display_name: string;
  bio?: string;
  avatar_url?: string;
}): Promise<{ user?: Profile; error?: string }> {
  const pool = await ensurePgReady();
  const email = input.email.trim().toLowerCase();
  const username = input.username.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, "");
  if (!email || !email.includes("@")) return { error: "Please provide a valid email address." };
  if (input.password.length < 6) return { error: "Password must be at least 6 characters." };
  if (username.length < 3) {
    return { error: "Username must be at least 3 characters (letters, numbers, _, ., -)." };
  }

  const existingEmail = await pool.query(
    "SELECT id FROM beyond_the_frame.users_auth WHERE email = $1",
    [email]
  );
  if ((existingEmail.rowCount ?? 0) > 0) return { error: "An account with this email already exists." };

  const existingUsername = await pool.query(
    "SELECT id FROM beyond_the_frame.profiles WHERE username = $1",
    [username]
  );
  if ((existingUsername.rowCount ?? 0) > 0) return { error: "This username is already taken." };

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const passwordHash = hashPassword(input.password);

  await pool.query(
    "INSERT INTO beyond_the_frame.users_auth (id, email, password_hash, created_at) VALUES ($1, $2, $3, $4)",
    [id, email, passwordHash, now]
  );
  await pool.query(
    `INSERT INTO beyond_the_frame.profiles (id, username, display_name, email, bio, avatar_url, location, is_private, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, '', false, $7, $7)`,
    [
      id,
      username,
      input.display_name.trim() || username,
      email,
      (input.bio ?? "").trim(),
      (input.avatar_url ?? "").trim(),
      now,
    ]
  );
  await pool.query(
    "INSERT INTO beyond_the_frame.collections (id, user_id, name, description, is_private, created_at) VALUES ($1, $2, $3, $4, false, $5)",
    [crypto.randomUUID(), id, "Saved Moments", "Photographs that stayed with me.", now]
  );

  await setLocalSessionCookie(id);
  const profileRes = await pool.query("SELECT * FROM beyond_the_frame.profiles WHERE id = $1", [id]);
  return { user: await rowToProfile(profileRes.rows[0], id) };
}

export async function pgLoginUser(input: {
  email: string;
  password: string;
}): Promise<{ user?: Profile; error?: string }> {
  const pool = await ensurePgReady();
  const email = input.email.trim().toLowerCase();
  const authRes = await pool.query<{ id: string; password_hash: string }>(
    "SELECT id, password_hash FROM beyond_the_frame.users_auth WHERE email = $1",
    [email]
  );
  const authRow = authRes.rows[0];
  if (!authRow || !verifyPassword(input.password, authRow.password_hash)) {
    return { error: "Invalid email or password." };
  }
  await setLocalSessionCookie(authRow.id);
  const profileRes = await pool.query("SELECT * FROM beyond_the_frame.profiles WHERE id = $1", [
    authRow.id,
  ]);
  return { user: await rowToProfile(profileRes.rows[0], authRow.id) };
}

export async function pgLogoutUser(): Promise<void> {
  await clearLocalSessionCookie();
}

export async function pgRequestPasswordReset(
  emailInput: string
): Promise<{ ok: boolean; resetToken?: string; message: string }> {
  const pool = await ensurePgReady();
  const email = emailInput.trim().toLowerCase();
  const res = await pool.query<{ id: string }>(
    "SELECT id FROM beyond_the_frame.users_auth WHERE email = $1",
    [email]
  );
  if (!res.rows[0]) {
    return {
      ok: true,
      message: "If an account exists for that email, a password reset token has been generated.",
    };
  }
  const token = crypto.randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  await pool.query(
    "INSERT INTO beyond_the_frame.password_resets (id, user_id, token, expires_at, used, created_at) VALUES ($1, $2, $3, $4, false, $5)",
    [crypto.randomUUID(), res.rows[0].id, token, expiresAt, new Date().toISOString()]
  );
  return {
    ok: true,
    resetToken: token,
    message: "Password reset token generated. Use it within 30 minutes.",
  };
}

export async function pgConfirmPasswordReset(input: {
  token: string;
  newPassword: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (input.newPassword.length < 6) {
    return { ok: false, error: "New password must be at least 6 characters." };
  }
  const pool = await ensurePgReady();
  const res = await pool.query<{ id: string; user_id: string; expires_at: string; used: boolean }>(
    "SELECT id, user_id, expires_at, used FROM beyond_the_frame.password_resets WHERE token = $1",
    [input.token.trim()]
  );
  const resetRow = res.rows[0];
  if (!resetRow || resetRow.used || new Date(resetRow.expires_at).getTime() < Date.now()) {
    return { ok: false, error: "Invalid or expired password reset token." };
  }
  const newHash = hashPassword(input.newPassword);
  await pool.query("UPDATE beyond_the_frame.users_auth SET password_hash = $1 WHERE id = $2", [
    newHash,
    resetRow.user_id,
  ]);
  await pool.query("UPDATE beyond_the_frame.password_resets SET used = true WHERE id = $1", [
    resetRow.id,
  ]);
  return { ok: true };
}

export async function pgGetProfileByUsername(
  username: string,
  viewerId?: string | null
): Promise<Profile | null> {
  const pool = await ensurePgReady();
  const res = await pool.query(
    "SELECT * FROM beyond_the_frame.profiles WHERE LOWER(username) = LOWER($1)",
    [username]
  );
  const row = res.rows[0];
  if (!row) return null;
  const profile = await rowToProfile(row, viewerId);
  if (profile.is_private && profile.id !== viewerId) {
    return { ...profile, bio: "This photographer's profile is set to private." };
  }
  return profile;
}

export async function pgUpdateProfile(
  userId: string,
  updates: {
    display_name?: string;
    username?: string;
    bio?: string;
    location?: string;
    avatar_url?: string;
    is_private?: boolean;
  }
): Promise<{ profile?: Profile; error?: string }> {
  const pool = await ensurePgReady();
  const currentRes = await pool.query("SELECT * FROM beyond_the_frame.profiles WHERE id = $1", [
    userId,
  ]);
  const current = currentRes.rows[0];
  if (!current) return { error: "Profile not found." };

  let nextUsername = String(current.username);
  if (updates.username !== undefined) {
    const cleaned = updates.username.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, "");
    if (cleaned.length < 3) return { error: "Username must be at least 3 characters." };
    const clash = await pool.query(
      "SELECT id FROM beyond_the_frame.profiles WHERE username = $1 AND id <> $2",
      [cleaned, userId]
    );
    if ((clash.rowCount ?? 0) > 0) return { error: "Username is already taken." };
    nextUsername = cleaned;
  }

  const now = new Date().toISOString();
  await pool.query(
    `UPDATE beyond_the_frame.profiles SET
      username = $1, display_name = $2, bio = $3, location = $4, avatar_url = $5, is_private = $6, updated_at = $7
     WHERE id = $8`,
    [
      nextUsername,
      (updates.display_name ?? String(current.display_name)).trim() || nextUsername,
      (updates.bio ?? String(current.bio ?? "")).trim(),
      (updates.location ?? String(current.location ?? "")).trim(),
      updates.avatar_url !== undefined ? updates.avatar_url.trim() : String(current.avatar_url ?? ""),
      updates.is_private !== undefined ? updates.is_private : Boolean(current.is_private),
      now,
      userId,
    ]
  );
  const updated = await pool.query("SELECT * FROM beyond_the_frame.profiles WHERE id = $1", [
    userId,
  ]);
  return { profile: await rowToProfile(updated.rows[0], userId) };
}

export async function pgListPhotographs(opts: {
  category?: string;
  search?: string;
  sort?: "latest" | "trending";
  viewerId?: string | null;
  authorId?: string;
  featuredOnly?: boolean;
  limit?: number;
}): Promise<Photograph[]> {
  const pool = await ensurePgReady();
  const conditions: string[] = ["p.moderation_status <> 'hidden'"];
  const params: Array<string | number> = [];
  let idx = 1;

  if (opts.category && opts.category !== "All") {
    conditions.push(`p.category = $${idx++}`);
    params.push(opts.category);
  }
  if (opts.authorId) {
    conditions.push(`p.user_id = $${idx++}`);
    params.push(opts.authorId);
  }
  if (opts.featuredOnly) {
    conditions.push("p.is_featured = true");
  }
  if (opts.search && opts.search.trim()) {
    const q = `%${opts.search.trim()}%`;
    conditions.push(
      `(p.title ILIKE $${idx} OR p.description ILIKE $${idx} OR p.capture_prompt ILIKE $${idx} OR p.location ILIKE $${idx} OR pr.username ILIKE $${idx} OR pr.display_name ILIKE $${idx})`
    );
    params.push(q);
    idx++;
  }
  if (opts.viewerId) {
    conditions.push(`(
      p.visibility = 'public'
      OR p.user_id = $${idx}
      OR (p.visibility = 'followers' AND EXISTS (
        SELECT 1 FROM beyond_the_frame.follows f WHERE f.following_id = p.user_id AND f.follower_id = $${idx}
      ))
    )`);
    params.push(opts.viewerId);
    idx++;
  } else {
    conditions.push("p.visibility = 'public'");
  }

  const orderBy =
    opts.sort === "trending"
      ? "(p.interpretations_count * 3 + p.likes_count * 2 + p.saves_count * 2) DESC, p.created_at DESC"
      : "p.created_at DESC";
  const limitClause = opts.limit ? `LIMIT ${Number(opts.limit)}` : "";

  const sql = `
    SELECT p.*
    FROM beyond_the_frame.photographs p
    JOIN beyond_the_frame.profiles pr ON pr.id = p.user_id
    WHERE ${conditions.join(" AND ")}
    ORDER BY ${orderBy}
    ${limitClause}
  `;
  const res = await pool.query(sql, params);
  return Promise.all(res.rows.map((r) => hydratePhotograph(r, opts.viewerId)));
}

export async function pgGetPhotographById(
  id: string,
  viewerId?: string | null
): Promise<Photograph | null> {
  const pool = await ensurePgReady();
  const res = await pool.query(
    "SELECT * FROM beyond_the_frame.photographs WHERE id = $1 AND moderation_status <> 'hidden'",
    [id]
  );
  const row = res.rows[0];
  if (!row) return null;

  const vis = String(row.visibility);
  const ownerId = String(row.user_id);
  if (vis === "private" && viewerId !== ownerId) return null;
  if (vis === "followers" && viewerId !== ownerId) {
    if (!viewerId) return null;
    const f = await pool.query(
      "SELECT 1 FROM beyond_the_frame.follows WHERE following_id = $1 AND follower_id = $2",
      [ownerId, viewerId]
    );
    if ((f.rowCount ?? 0) === 0) return null;
  }

  return hydratePhotograph(row, viewerId);
}

export async function pgCreatePhotograph(
  userId: string,
  input: {
    title: string;
    description: string;
    image_url: string;
    aspect_ratio?: string;
    category: PhotoCategory;
    location?: string;
    date_captured?: string | null;
    capture_prompt: string;
    personal_meaning?: string;
    visibility?: Visibility;
  }
): Promise<{ photograph?: Photograph; error?: string }> {
  if (!input.title.trim()) return { error: "Photograph title is required." };
  if (!input.image_url.trim()) return { error: "Please upload an image." };
  if (!input.capture_prompt.trim()) {
    return { error: "Please share what made you capture this photograph." };
  }
  const pool = await ensurePgReady();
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
      userId,
      input.title.trim(),
      (input.description ?? "").trim(),
      input.image_url.trim(),
      input.aspect_ratio || "4/5",
      input.category,
      (input.location ?? "").trim(),
      input.date_captured || null,
      input.capture_prompt.trim(),
      (input.personal_meaning ?? "").trim(),
      input.visibility || "public",
      now,
    ]
  );

  const res = await pool.query("SELECT * FROM beyond_the_frame.photographs WHERE id = $1", [id]);
  return { photograph: await hydratePhotograph(res.rows[0], userId) };
}

export async function pgUpdatePhotograph(
  userId: string,
  photoId: string,
  updates: {
    title?: string;
    description?: string;
    category?: PhotoCategory;
    location?: string;
    date_captured?: string | null;
    capture_prompt?: string;
    personal_meaning?: string;
    meaning_revealed?: boolean;
    visibility?: Visibility;
  }
): Promise<{ photograph?: Photograph; error?: string; status?: number }> {
  const pool = await ensurePgReady();
  const exRes = await pool.query("SELECT * FROM beyond_the_frame.photographs WHERE id = $1", [
    photoId,
  ]);
  const existing = exRes.rows[0];
  if (!existing) return { error: "Photograph not found.", status: 404 };
  if (String(existing.user_id) !== userId) {
    return { error: "You can only edit your own photographs.", status: 403 };
  }

  const now = new Date().toISOString();
  const wasRevealed = Boolean(existing.meaning_revealed);
  const nextRevealed =
    updates.meaning_revealed !== undefined ? updates.meaning_revealed : wasRevealed;

  await pool.query(
    `UPDATE beyond_the_frame.photographs SET
      title = $1, description = $2, category = $3, location = $4, date_captured = $5,
      capture_prompt = $6, personal_meaning = $7, meaning_revealed = $8, visibility = $9, updated_at = $10
     WHERE id = $11 AND user_id = $12`,
    [
      (updates.title ?? String(existing.title)).trim(),
      (updates.description ?? String(existing.description ?? "")).trim(),
      updates.category ?? String(existing.category),
      (updates.location ?? String(existing.location ?? "")).trim(),
      updates.date_captured !== undefined ? updates.date_captured : existing.date_captured,
      (updates.capture_prompt ?? String(existing.capture_prompt)).trim(),
      (updates.personal_meaning ?? String(existing.personal_meaning ?? "")).trim(),
      nextRevealed,
      updates.visibility ?? String(existing.visibility),
      now,
      photoId,
      userId,
    ]
  );

  if (!wasRevealed && nextRevealed) {
    const actorRes = await pool.query<{ username: string }>(
      "SELECT username FROM beyond_the_frame.profiles WHERE id = $1",
      [userId]
    );
    const interps = await pool.query<{ user_id: string }>(
      "SELECT DISTINCT user_id FROM beyond_the_frame.interpretations WHERE photograph_id = $1 AND user_id <> $2",
      [photoId, userId]
    );
    const title = (updates.title ?? String(existing.title)).trim();
    for (const row of interps.rows) {
      await pool.query(
        `INSERT INTO beyond_the_frame.notifications (id, recipient_id, actor_id, type, photograph_id, interpretation_id, message, is_read, created_at)
         VALUES ($1, $2, $3, 'meaning_revealed', $4, NULL, $5, false, $6)`,
        [
          crypto.randomUUID(),
          row.user_id,
          userId,
          photoId,
          `${actorRes.rows[0]?.username ?? "Photographer"} revealed their personal meaning for "${title}"`,
          now,
        ]
      );
    }
  }

  const updated = await pool.query("SELECT * FROM beyond_the_frame.photographs WHERE id = $1", [
    photoId,
  ]);
  return { photograph: await hydratePhotograph(updated.rows[0], userId) };
}

export async function pgDeletePhotograph(
  userId: string,
  photoId: string
): Promise<{ ok: boolean; error?: string; status?: number }> {
  const pool = await ensurePgReady();
  const exRes = await pool.query<{ user_id: string }>(
    "SELECT user_id FROM beyond_the_frame.photographs WHERE id = $1",
    [photoId]
  );
  if (!exRes.rows[0]) return { ok: false, error: "Photograph not found.", status: 404 };
  if (exRes.rows[0].user_id !== userId) {
    return { ok: false, error: "You can only delete your own photographs.", status: 403 };
  }
  await pool.query("DELETE FROM beyond_the_frame.photographs WHERE id = $1 AND user_id = $2", [
    photoId,
    userId,
  ]);
  return { ok: true };
}

export async function pgListInterpretationsForPhoto(
  photoId: string,
  viewerId?: string | null
): Promise<Interpretation[]> {
  const pool = await ensurePgReady();
  const res = await pool.query(
    "SELECT * FROM beyond_the_frame.interpretations WHERE photograph_id = $1 AND moderation_status <> 'hidden' ORDER BY created_at DESC",
    [photoId]
  );

  return Promise.all(
    res.rows.map(async (row) => {
      const id = String(row.id);
      const [authorRes, commentsRes] = await Promise.all([
        pool.query("SELECT * FROM beyond_the_frame.profiles WHERE id = $1", [String(row.user_id)]),
        pool.query(
          "SELECT * FROM beyond_the_frame.comments WHERE interpretation_id = $1 ORDER BY created_at ASC",
          [id]
        ),
      ]);

      const comments: CommentItem[] = await Promise.all(
        commentsRes.rows.map(async (c) => {
          const cAuthorRes = await pool.query(
            "SELECT * FROM beyond_the_frame.profiles WHERE id = $1",
            [String(c.user_id)]
          );
          return {
            id: String(c.id),
            photograph_id: String(c.photograph_id),
            interpretation_id: c.interpretation_id ? String(c.interpretation_id) : null,
            user_id: String(c.user_id),
            content: String(c.content),
            created_at: new Date(String(c.created_at)).toISOString(),
            author: cAuthorRes.rows[0]
              ? await rowToProfile(cAuthorRes.rows[0], viewerId)
              : undefined,
          };
        })
      );

      return {
        id,
        photograph_id: String(row.photograph_id),
        user_id: String(row.user_id),
        content: String(row.content),
        emotion: String(row.emotion),
        moderation_status: String(row.moderation_status) as Interpretation["moderation_status"],
        created_at: new Date(String(row.created_at)).toISOString(),
        updated_at: new Date(String(row.updated_at)).toISOString(),
        author: authorRes.rows[0] ? await rowToProfile(authorRes.rows[0], viewerId) : undefined,
        comments,
      };
    })
  );
}

export async function pgListInterpretationsByUser(userId: string): Promise<Interpretation[]> {
  const pool = await ensurePgReady();
  const res = await pool.query(
    `SELECT i.*, p.title AS photo_title, p.image_url AS photo_image_url, p.category AS photo_category, pr.username AS photo_author_username
     FROM beyond_the_frame.interpretations i
     JOIN beyond_the_frame.photographs p ON p.id = i.photograph_id
     JOIN beyond_the_frame.profiles pr ON pr.id = p.user_id
     WHERE i.user_id = $1 AND i.moderation_status <> 'hidden' AND p.moderation_status <> 'hidden'
     ORDER BY i.created_at DESC`,
    [userId]
  );

  return res.rows.map((row) => ({
    id: String(row.id),
    photograph_id: String(row.photograph_id),
    user_id: String(row.user_id),
    content: String(row.content),
    emotion: String(row.emotion),
    moderation_status: String(row.moderation_status) as Interpretation["moderation_status"],
    created_at: new Date(String(row.created_at)).toISOString(),
    updated_at: new Date(String(row.updated_at)).toISOString(),
    photograph: {
      id: String(row.photograph_id),
      title: String(row.photo_title),
      image_url: String(row.photo_image_url),
      category: String(row.photo_category) as PhotoCategory,
      author_username: String(row.photo_author_username),
    },
  }));
}

export async function pgCreateInterpretation(
  userId: string,
  input: { photograph_id: string; content: string; emotion: string }
): Promise<{ interpretation?: Interpretation; error?: string }> {
  const content = input.content.trim();
  if (content.length < 3) {
    return { error: "Please share at least a brief sentence about what you see." };
  }
  const pool = await ensurePgReady();
  const photoRes = await pool.query<{ id: string; user_id: string; title: string }>(
    "SELECT id, user_id, title FROM beyond_the_frame.photographs WHERE id = $1",
    [input.photograph_id]
  );
  const photo = photoRes.rows[0];
  if (!photo) return { error: "Photograph not found." };

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const emotion = input.emotion.trim() || "Contemplation";

  await pool.query(
    `INSERT INTO beyond_the_frame.interpretations (id, photograph_id, user_id, content, emotion, moderation_status, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, 'approved', $6, $6)`,
    [id, input.photograph_id, userId, content, emotion, now]
  );
  await pool.query(
    "UPDATE beyond_the_frame.photographs SET interpretations_count = (SELECT COUNT(*) FROM beyond_the_frame.interpretations WHERE photograph_id = $1 AND moderation_status <> 'hidden') WHERE id = $1",
    [input.photograph_id]
  );

  if (photo.user_id !== userId) {
    const actorRes = await pool.query<{ username: string }>(
      "SELECT username FROM beyond_the_frame.profiles WHERE id = $1",
      [userId]
    );
    await pool.query(
      `INSERT INTO beyond_the_frame.notifications (id, recipient_id, actor_id, type, photograph_id, interpretation_id, message, is_read, created_at)
       VALUES ($1, $2, $3, 'interpretation', $4, $5, $6, false, $7)`,
      [
        crypto.randomUUID(),
        photo.user_id,
        userId,
        photo.id,
        id,
        `${actorRes.rows[0]?.username ?? "Someone"} shared a ${emotion} perspective on "${photo.title}"`,
        now,
      ]
    );
  }

  const list = await pgListInterpretationsForPhoto(input.photograph_id, userId);
  return { interpretation: list.find((item) => item.id === id) };
}

export async function pgDeleteInterpretation(
  userId: string,
  interpretationId: string
): Promise<{ ok: boolean; error?: string; status?: number }> {
  const pool = await ensurePgReady();
  const exRes = await pool.query<{ user_id: string; photograph_id: string }>(
    "SELECT user_id, photograph_id FROM beyond_the_frame.interpretations WHERE id = $1",
    [interpretationId]
  );
  const existing = exRes.rows[0];
  if (!existing) return { ok: false, error: "Interpretation not found.", status: 404 };
  if (existing.user_id !== userId) {
    return { ok: false, error: "You can only delete your own interpretations.", status: 403 };
  }
  await pool.query(
    "DELETE FROM beyond_the_frame.interpretations WHERE id = $1 AND user_id = $2",
    [interpretationId, userId]
  );
  await pool.query(
    "UPDATE beyond_the_frame.photographs SET interpretations_count = (SELECT COUNT(*) FROM beyond_the_frame.interpretations WHERE photograph_id = $1 AND moderation_status <> 'hidden') WHERE id = $1",
    [existing.photograph_id]
  );
  return { ok: true };
}

export async function pgCreateComment(
  userId: string,
  input: { photograph_id: string; interpretation_id?: string | null; content: string }
): Promise<{ comment?: CommentItem; error?: string }> {
  const content = input.content.trim();
  if (!content) return { error: "Comment cannot be empty." };
  const pool = await ensurePgReady();
  const photoRes = await pool.query<{ id: string; user_id: string; title: string }>(
    "SELECT id, user_id, title FROM beyond_the_frame.photographs WHERE id = $1",
    [input.photograph_id]
  );
  const photo = photoRes.rows[0];
  if (!photo) return { error: "Photograph not found." };

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await pool.query(
    "INSERT INTO beyond_the_frame.comments (id, photograph_id, interpretation_id, user_id, content, created_at) VALUES ($1, $2, $3, $4, $5, $6)",
    [id, input.photograph_id, input.interpretation_id ?? null, userId, content, now]
  );

  let recipientId = photo.user_id;
  if (input.interpretation_id) {
    const interpRes = await pool.query<{ user_id: string }>(
      "SELECT user_id FROM beyond_the_frame.interpretations WHERE id = $1",
      [input.interpretation_id]
    );
    if (interpRes.rows[0]) recipientId = interpRes.rows[0].user_id;
  }
  if (recipientId !== userId) {
    const actorRes = await pool.query<{ username: string }>(
      "SELECT username FROM beyond_the_frame.profiles WHERE id = $1",
      [userId]
    );
    await pool.query(
      `INSERT INTO beyond_the_frame.notifications (id, recipient_id, actor_id, type, photograph_id, interpretation_id, message, is_read, created_at)
       VALUES ($1, $2, $3, 'comment', $4, $5, $6, false, $7)`,
      [
        crypto.randomUUID(),
        recipientId,
        userId,
        photo.id,
        input.interpretation_id ?? null,
        `${actorRes.rows[0]?.username ?? "Someone"} replied to an interpretation on "${photo.title}"`,
        now,
      ]
    );
  }

  const authorRes = await pool.query("SELECT * FROM beyond_the_frame.profiles WHERE id = $1", [
    userId,
  ]);
  return {
    comment: {
      id,
      photograph_id: input.photograph_id,
      interpretation_id: input.interpretation_id ?? null,
      user_id: userId,
      content,
      created_at: now,
      author: await rowToProfile(authorRes.rows[0], userId),
    },
  };
}

export async function pgToggleLike(
  userId: string,
  photographId: string
): Promise<{ liked: boolean; likes_count: number; error?: string }> {
  const pool = await ensurePgReady();
  const photoRes = await pool.query<{ id: string; user_id: string; title: string }>(
    "SELECT id, user_id, title FROM beyond_the_frame.photographs WHERE id = $1",
    [photographId]
  );
  const photo = photoRes.rows[0];
  if (!photo) return { liked: false, likes_count: 0, error: "Photograph not found." };

  const exRes = await pool.query<{ id: string }>(
    "SELECT id FROM beyond_the_frame.likes WHERE photograph_id = $1 AND user_id = $2",
    [photographId, userId]
  );
  let liked = false;
  if (exRes.rows[0]) {
    await pool.query("DELETE FROM beyond_the_frame.likes WHERE id = $1", [exRes.rows[0].id]);
  } else {
    const now = new Date().toISOString();
    await pool.query(
      "INSERT INTO beyond_the_frame.likes (id, photograph_id, user_id, created_at) VALUES ($1, $2, $3, $4)",
      [crypto.randomUUID(), photographId, userId, now]
    );
    liked = true;
    if (photo.user_id !== userId) {
      const actorRes = await pool.query<{ username: string }>(
        "SELECT username FROM beyond_the_frame.profiles WHERE id = $1",
        [userId]
      );
      await pool.query(
        `INSERT INTO beyond_the_frame.notifications (id, recipient_id, actor_id, type, photograph_id, interpretation_id, message, is_read, created_at)
         VALUES ($1, $2, $3, 'like', $4, NULL, $5, false, $6)`,
        [
          crypto.randomUUID(),
          photo.user_id,
          userId,
          photo.id,
          `${actorRes.rows[0]?.username ?? "Someone"} resonated with "${photo.title}"`,
          now,
        ]
      );
    }
  }

  await pool.query(
    "UPDATE beyond_the_frame.photographs SET likes_count = (SELECT COUNT(*) FROM beyond_the_frame.likes WHERE photograph_id = $1) WHERE id = $1",
    [photographId]
  );
  const countRes = await pool.query<{ likes_count: number }>(
    "SELECT likes_count FROM beyond_the_frame.photographs WHERE id = $1",
    [photographId]
  );
  return { liked, likes_count: Number(countRes.rows[0]?.likes_count ?? 0) };
}

export async function pgToggleFollow(
  followerId: string,
  followingId: string
): Promise<{ following: boolean; followers_count: number; error?: string }> {
  if (followerId === followingId) {
    return { following: false, followers_count: 0, error: "You cannot follow yourself." };
  }
  const pool = await ensurePgReady();
  const exRes = await pool.query<{ id: string }>(
    "SELECT id FROM beyond_the_frame.follows WHERE follower_id = $1 AND following_id = $2",
    [followerId, followingId]
  );
  let following = false;
  if (exRes.rows[0]) {
    await pool.query("DELETE FROM beyond_the_frame.follows WHERE id = $1", [exRes.rows[0].id]);
  } else {
    const now = new Date().toISOString();
    await pool.query(
      "INSERT INTO beyond_the_frame.follows (id, follower_id, following_id, created_at) VALUES ($1, $2, $3, $4)",
      [crypto.randomUUID(), followerId, followingId, now]
    );
    following = true;
    const actorRes = await pool.query<{ username: string }>(
      "SELECT username FROM beyond_the_frame.profiles WHERE id = $1",
      [followerId]
    );
    await pool.query(
      `INSERT INTO beyond_the_frame.notifications (id, recipient_id, actor_id, type, photograph_id, interpretation_id, message, is_read, created_at)
       VALUES ($1, $2, $3, 'follow', NULL, NULL, $4, false, $5)`,
      [
        crypto.randomUUID(),
        followingId,
        followerId,
        `${actorRes.rows[0]?.username ?? "Someone"} started following your perspective`,
        now,
      ]
    );
  }
  const countRes = await pool.query<{ c: string }>(
    "SELECT COUNT(*) AS c FROM beyond_the_frame.follows WHERE following_id = $1",
    [followingId]
  );
  return { following, followers_count: Number(countRes.rows[0]?.c ?? 0) };
}

export async function pgGetUserCollections(userId: string): Promise<Collection[]> {
  const pool = await ensurePgReady();
  const res = await pool.query(
    `SELECT c.*, (SELECT COUNT(*) FROM beyond_the_frame.collection_items ci WHERE ci.collection_id = c.id) AS items_count
     FROM beyond_the_frame.collections c
     WHERE c.user_id = $1 ORDER BY c.created_at ASC`,
    [userId]
  );
  return res.rows.map((c) => ({
    id: String(c.id),
    user_id: String(c.user_id),
    name: String(c.name),
    description: String(c.description ?? ""),
    is_private: Boolean(c.is_private),
    created_at: new Date(String(c.created_at)).toISOString(),
    items_count: Number(c.items_count ?? 0),
  }));
}

export async function pgCreateCollection(
  userId: string,
  input: { name: string; description?: string; is_private?: boolean }
): Promise<{ collection?: Collection; error?: string }> {
  const name = input.name.trim();
  if (!name) return { error: "Collection name is required." };
  const pool = await ensurePgReady();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await pool.query(
    "INSERT INTO beyond_the_frame.collections (id, user_id, name, description, is_private, created_at) VALUES ($1, $2, $3, $4, $5, $6)",
    [id, userId, name, (input.description ?? "").trim(), Boolean(input.is_private), now]
  );
  return {
    collection: {
      id,
      user_id: userId,
      name,
      description: (input.description ?? "").trim(),
      is_private: Boolean(input.is_private),
      created_at: now,
      items_count: 0,
    },
  };
}

export async function pgToggleSavePhotograph(
  userId: string,
  photographId: string,
  collectionId?: string
): Promise<{ saved: boolean; saves_count: number; collection_id?: string; error?: string }> {
  const pool = await ensurePgReady();
  const photoRes = await pool.query<{ id: string; user_id: string; title: string }>(
    "SELECT id, user_id, title FROM beyond_the_frame.photographs WHERE id = $1",
    [photographId]
  );
  const photo = photoRes.rows[0];
  if (!photo) return { saved: false, saves_count: 0, error: "Photograph not found." };

  let targetCollectionId = collectionId;
  if (!targetCollectionId) {
    const colRes = await pool.query<{ id: string }>(
      "SELECT id FROM beyond_the_frame.collections WHERE user_id = $1 ORDER BY created_at ASC LIMIT 1",
      [userId]
    );
    targetCollectionId = colRes.rows[0]?.id;
    if (!targetCollectionId) {
      targetCollectionId = crypto.randomUUID();
      await pool.query(
        "INSERT INTO beyond_the_frame.collections (id, user_id, name, description, is_private, created_at) VALUES ($1, $2, 'Saved Moments', 'Photographs that stayed with me.', false, $3)",
        [targetCollectionId, userId, new Date().toISOString()]
      );
    }
  }

  const exRes = await pool.query<{ id: string }>(
    "SELECT id FROM beyond_the_frame.collection_items WHERE collection_id = $1 AND photograph_id = $2",
    [targetCollectionId, photographId]
  );
  let saved = false;
  if (exRes.rows[0]) {
    await pool.query("DELETE FROM beyond_the_frame.collection_items WHERE id = $1", [
      exRes.rows[0].id,
    ]);
  } else {
    const now = new Date().toISOString();
    await pool.query(
      "INSERT INTO beyond_the_frame.collection_items (id, collection_id, photograph_id, user_id, created_at) VALUES ($1, $2, $3, $4, $5)",
      [crypto.randomUUID(), targetCollectionId, photographId, userId, now]
    );
    saved = true;
    if (photo.user_id !== userId) {
      const actorRes = await pool.query<{ username: string }>(
        "SELECT username FROM beyond_the_frame.profiles WHERE id = $1",
        [userId]
      );
      await pool.query(
        `INSERT INTO beyond_the_frame.notifications (id, recipient_id, actor_id, type, photograph_id, interpretation_id, message, is_read, created_at)
         VALUES ($1, $2, $3, 'save', $4, NULL, $5, false, $6)`,
        [
          crypto.randomUUID(),
          photo.user_id,
          userId,
          photo.id,
          `${actorRes.rows[0]?.username ?? "Someone"} saved "${photo.title}" to a collection`,
          now,
        ]
      );
    }
  }

  await pool.query(
    "UPDATE beyond_the_frame.photographs SET saves_count = (SELECT COUNT(DISTINCT user_id) FROM beyond_the_frame.collection_items WHERE photograph_id = $1) WHERE id = $1",
    [photographId]
  );
  const countRes = await pool.query<{ saves_count: number }>(
    "SELECT saves_count FROM beyond_the_frame.photographs WHERE id = $1",
    [photographId]
  );
  const anySaved = await pool.query(
    "SELECT 1 FROM beyond_the_frame.collection_items WHERE photograph_id = $1 AND user_id = $2",
    [photographId, userId]
  );

  return {
    saved: collectionId ? saved : (anySaved.rowCount ?? 0) > 0,
    saves_count: Number(countRes.rows[0]?.saves_count ?? 0),
    collection_id: targetCollectionId,
  };
}

export async function pgGetSavedPhotographs(
  userId: string,
  viewerId?: string | null
): Promise<Photograph[]> {
  const pool = await ensurePgReady();
  const res = await pool.query(
    `SELECT DISTINCT ON (p.id) p.*
     FROM beyond_the_frame.collection_items ci
     JOIN beyond_the_frame.photographs p ON p.id = ci.photograph_id
     WHERE ci.user_id = $1 AND p.moderation_status <> 'hidden'
     ORDER BY p.id, ci.created_at DESC`,
    [userId]
  );
  return Promise.all(res.rows.map((r) => hydratePhotograph(r, viewerId)));
}

export async function pgGetFollowLists(
  profileId: string,
  viewerId?: string | null
): Promise<{ followers: Profile[]; following: Profile[] }> {
  const pool = await ensurePgReady();
  const [f1, f2] = await Promise.all([
    pool.query(
      `SELECT pr.* FROM beyond_the_frame.follows f JOIN beyond_the_frame.profiles pr ON pr.id = f.follower_id
       WHERE f.following_id = $1 ORDER BY f.created_at DESC`,
      [profileId]
    ),
    pool.query(
      `SELECT pr.* FROM beyond_the_frame.follows f JOIN beyond_the_frame.profiles pr ON pr.id = f.following_id
       WHERE f.follower_id = $1 ORDER BY f.created_at DESC`,
      [profileId]
    ),
  ]);
  return {
    followers: await Promise.all(f1.rows.map((r) => rowToProfile(r, viewerId))),
    following: await Promise.all(f2.rows.map((r) => rowToProfile(r, viewerId))),
  };
}

export async function pgGetNotifications(userId: string): Promise<NotificationItem[]> {
  const pool = await ensurePgReady();
  const res = await pool.query(
    "SELECT * FROM beyond_the_frame.notifications WHERE recipient_id = $1 ORDER BY created_at DESC LIMIT 40",
    [userId]
  );
  return Promise.all(
    res.rows.map(async (r) => {
      const [actorRes, photoRes] = await Promise.all([
        pool.query("SELECT * FROM beyond_the_frame.profiles WHERE id = $1", [String(r.actor_id)]),
        r.photograph_id
          ? pool.query<{ id: string; title: string; image_url: string }>(
              "SELECT id, title, image_url FROM beyond_the_frame.photographs WHERE id = $1",
              [String(r.photograph_id)]
            )
          : Promise.resolve({ rows: [] }),
      ]);
      return {
        id: String(r.id),
        recipient_id: String(r.recipient_id),
        actor_id: String(r.actor_id),
        type: String(r.type) as NotificationItem["type"],
        photograph_id: r.photograph_id ? String(r.photograph_id) : null,
        interpretation_id: r.interpretation_id ? String(r.interpretation_id) : null,
        message: String(r.message),
        is_read: Boolean(r.is_read),
        created_at: new Date(String(r.created_at)).toISOString(),
        actor: actorRes.rows[0] ? await rowToProfile(actorRes.rows[0], userId) : undefined,
        photograph: photoRes.rows[0] ?? null,
      };
    })
  );
}

export async function pgMarkNotificationsRead(
  userId: string,
  notificationId?: string
): Promise<void> {
  const pool = await ensurePgReady();
  if (notificationId) {
    await pool.query(
      "UPDATE beyond_the_frame.notifications SET is_read = true WHERE id = $1 AND recipient_id = $2",
      [notificationId, userId]
    );
  } else {
    await pool.query(
      "UPDATE beyond_the_frame.notifications SET is_read = true WHERE recipient_id = $1",
      [userId]
    );
  }
}

export async function pgCreateReport(
  reporterId: string,
  input: {
    target_type: "photograph" | "interpretation" | "comment" | "profile";
    target_id: string;
    reason: string;
    details?: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  if (!input.reason.trim()) return { ok: false, error: "Please select a reason." };
  const pool = await ensurePgReady();
  await pool.query(
    "INSERT INTO beyond_the_frame.reports (id, reporter_id, target_type, target_id, reason, details, status, created_at) VALUES ($1, $2, $3, $4, $5, $6, 'open', $7)",
    [
      crypto.randomUUID(),
      reporterId,
      input.target_type,
      input.target_id,
      input.reason.trim(),
      (input.details ?? "").trim(),
      new Date().toISOString(),
    ]
  );
  if (input.target_type === "photograph") {
    await pool.query(
      "UPDATE beyond_the_frame.photographs SET moderation_status = 'flagged' WHERE id = $1",
      [input.target_id]
    );
  } else if (input.target_type === "interpretation") {
    await pool.query(
      "UPDATE beyond_the_frame.interpretations SET moderation_status = 'flagged' WHERE id = $1",
      [input.target_id]
    );
  }
  return { ok: true };
}

export async function pgSaveMediaFile(
  bucket: string,
  filename: string,
  contentType: string,
  buffer: Buffer
): Promise<void> {
  const pool = await ensurePgReady();
  await pool.query(
    `INSERT INTO beyond_the_frame.media_files (id, bucket, filename, content_type, data)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (bucket, filename) DO UPDATE SET data = EXCLUDED.data`,
    [crypto.randomUUID(), bucket, filename, contentType, buffer]
  );
}

export async function pgGetMediaFile(
  bucket: string,
  filename: string
): Promise<{ content_type: string; data: Buffer } | null> {
  const pool = await ensurePgReady();
  const res = await pool.query<{ content_type: string; data: Buffer }>(
    "SELECT content_type, data FROM beyond_the_frame.media_files WHERE bucket = $1 AND filename = $2",
    [bucket, filename]
  );
  return res.rows[0] ?? null;
}
