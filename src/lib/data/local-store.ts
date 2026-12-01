import crypto from "node:crypto";
import { getLocalDb } from "@/lib/local-db";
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

function rowToProfile(row: Record<string, unknown>, viewerId?: string | null): Profile {
  const db = getLocalDb();
  const id = String(row.id);
  const followersCount = (
    db.prepare("SELECT COUNT(*) as c FROM follows WHERE following_id = ?").get(id) as { c: number }
  ).c;
  const followingCount = (
    db.prepare("SELECT COUNT(*) as c FROM follows WHERE follower_id = ?").get(id) as { c: number }
  ).c;
  const photosCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM photographs WHERE user_id = ? AND moderation_status <> 'hidden'")
      .get(id) as { c: number }
  ).c;
  const interpsCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM interpretations WHERE user_id = ? AND moderation_status <> 'hidden'")
      .get(id) as { c: number }
  ).c;

  let isFollowing = false;
  if (viewerId && viewerId !== id) {
    const f = db
      .prepare("SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?")
      .get(viewerId, id);
    isFollowing = Boolean(f);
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
    created_at: String(row.created_at),
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
    followers_count: followersCount,
    following_count: followingCount,
    photographs_count: photosCount,
    interpretations_count: interpsCount,
    is_following: isFollowing,
  };
}

function hydratePhotograph(row: Record<string, unknown>, viewerId?: string | null): Photograph {
  const db = getLocalDb();
  const id = String(row.id);
  const userId = String(row.user_id);

  const authorRow = db
    .prepare("SELECT id, username, display_name, bio, avatar_url, location, is_private, created_at FROM profiles WHERE id = ?")
    .get(userId) as Record<string, unknown> | undefined;

  let viewerHasLiked = false;
  let viewerHasSaved = false;
  let viewerSavedCollectionIds: string[] = [];
  let viewerHasInterpreted = false;

  if (viewerId) {
    viewerHasLiked = Boolean(
      db.prepare("SELECT 1 FROM likes WHERE photograph_id = ? AND user_id = ?").get(id, viewerId)
    );
    const savedRows = db
      .prepare("SELECT collection_id FROM collection_items WHERE photograph_id = ? AND user_id = ?")
      .all(id, viewerId) as Array<{ collection_id: string }>;
    viewerSavedCollectionIds = savedRows.map((r) => r.collection_id);
    viewerHasSaved = viewerSavedCollectionIds.length > 0;
    viewerHasInterpreted = Boolean(
      db
        .prepare("SELECT 1 FROM interpretations WHERE photograph_id = ? AND user_id = ?")
        .get(id, viewerId)
    );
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
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    author: authorRow ? rowToProfile(authorRow, viewerId) : undefined,
    viewer_has_liked: viewerHasLiked,
    viewer_has_saved: viewerHasSaved,
    viewer_saved_collection_ids: viewerSavedCollectionIds,
    viewer_has_interpreted: viewerHasInterpreted,
  };
}

export async function localGetCurrentUser(): Promise<Profile | null> {
  const userId = await getLocalSessionUserId();
  if (!userId) return null;
  const db = getLocalDb();
  const row = db.prepare("SELECT * FROM profiles WHERE id = ?").get(userId) as
    | Record<string, unknown>
    | undefined;
  return row ? rowToProfile(row, userId) : null;
}

export async function localRegisterUser(input: {
  email: string;
  password: string;
  username: string;
  display_name: string;
  bio?: string;
  avatar_url?: string;
}): Promise<{ user?: Profile; error?: string }> {
  const db = getLocalDb();
  const email = input.email.trim().toLowerCase();
  const username = input.username.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, "");
  if (!email || !email.includes("@")) return { error: "Please provide a valid email address." };
  if (input.password.length < 6) return { error: "Password must be at least 6 characters." };
  if (username.length < 3) {
    return { error: "Username must be at least 3 characters (letters, numbers, _, ., -)." };
  }

  const existingEmail = db.prepare("SELECT id FROM users_auth WHERE email = ?").get(email);
  if (existingEmail) return { error: "An account with this email already exists." };

  const existingUsername = db.prepare("SELECT id FROM profiles WHERE username = ?").get(username);
  if (existingUsername) return { error: "This username is already taken." };

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const passwordHash = hashPassword(input.password);

  db.prepare("INSERT INTO users_auth (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)").run(
    id,
    email,
    passwordHash,
    now
  );
  db.prepare(
    `INSERT INTO profiles (id, username, display_name, email, bio, avatar_url, location, is_private, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, '', 0, ?, ?)`
  ).run(
    id,
    username,
    input.display_name.trim() || username,
    email,
    (input.bio ?? "").trim(),
    (input.avatar_url ?? "").trim(),
    now,
    now
  );
  db.prepare(
    "INSERT INTO collections (id, user_id, name, description, is_private, created_at) VALUES (?, ?, ?, ?, 0, ?)"
  ).run(crypto.randomUUID(), id, "Saved Moments", "Photographs that stayed with me.", now);

  await setLocalSessionCookie(id);
  const row = db.prepare("SELECT * FROM profiles WHERE id = ?").get(id) as Record<string, unknown>;
  return { user: rowToProfile(row, id) };
}

export async function localLoginUser(input: {
  email: string;
  password: string;
}): Promise<{ user?: Profile; error?: string }> {
  const db = getLocalDb();
  const email = input.email.trim().toLowerCase();
  const authRow = db
    .prepare("SELECT id, password_hash FROM users_auth WHERE email = ?")
    .get(email) as { id: string; password_hash: string } | undefined;

  if (!authRow || !verifyPassword(input.password, authRow.password_hash)) {
    return { error: "Invalid email or password." };
  }

  await setLocalSessionCookie(authRow.id);
  const profileRow = db
    .prepare("SELECT * FROM profiles WHERE id = ?")
    .get(authRow.id) as Record<string, unknown>;
  return { user: rowToProfile(profileRow, authRow.id) };
}

export async function localLogoutUser(): Promise<void> {
  await clearLocalSessionCookie();
}

export async function localRequestPasswordReset(
  emailInput: string
): Promise<{ ok: boolean; resetToken?: string; message: string }> {
  const db = getLocalDb();
  const email = emailInput.trim().toLowerCase();
  const user = db.prepare("SELECT id FROM users_auth WHERE email = ?").get(email) as
    | { id: string }
    | undefined;

  if (!user) {
    return {
      ok: true,
      message: "If an account exists for that email, a password reset token has been generated.",
    };
  }

  const token = crypto.randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  db.prepare(
    "INSERT INTO password_resets (id, user_id, token, expires_at, used, created_at) VALUES (?, ?, ?, ?, 0, ?)"
  ).run(crypto.randomUUID(), user.id, token, expiresAt, new Date().toISOString());

  return {
    ok: true,
    resetToken: token,
    message: "Password reset link generated. Use it within 30 minutes.",
  };
}

export async function localConfirmPasswordReset(input: {
  token: string;
  newPassword: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (input.newPassword.length < 6) {
    return { ok: false, error: "New password must be at least 6 characters." };
  }
  const db = getLocalDb();
  const resetRow = db
    .prepare("SELECT id, user_id, expires_at, used FROM password_resets WHERE token = ?")
    .get(input.token.trim()) as
    | { id: string; user_id: string; expires_at: string; used: number }
    | undefined;

  if (!resetRow || resetRow.used || new Date(resetRow.expires_at).getTime() < Date.now()) {
    return { ok: false, error: "Invalid or expired password reset token." };
  }

  const newHash = hashPassword(input.newPassword);
  db.prepare("UPDATE users_auth SET password_hash = ? WHERE id = ?").run(newHash, resetRow.user_id);
  db.prepare("UPDATE password_resets SET used = 1 WHERE id = ?").run(resetRow.id);
  return { ok: true };
}

export async function localGetProfileByUsername(
  username: string,
  viewerId?: string | null
): Promise<Profile | null> {
  const db = getLocalDb();
  const row = db
    .prepare("SELECT * FROM profiles WHERE LOWER(username) = LOWER(?)")
    .get(username) as Record<string, unknown> | undefined;
  if (!row) return null;
  if (Boolean(row.is_private) && String(row.id) !== viewerId) {
    return {
      ...rowToProfile(row, viewerId),
      bio: "This photographer's profile is set to private.",
    };
  }
  return rowToProfile(row, viewerId);
}

export async function localUpdateProfile(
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
  const db = getLocalDb();
  const current = db.prepare("SELECT * FROM profiles WHERE id = ?").get(userId) as
    | Record<string, unknown>
    | undefined;
  if (!current) return { error: "Profile not found." };

  let nextUsername = String(current.username);
  if (updates.username !== undefined) {
    const cleaned = updates.username.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, "");
    if (cleaned.length < 3) return { error: "Username must be at least 3 characters." };
    const clash = db
      .prepare("SELECT id FROM profiles WHERE username = ? AND id <> ?")
      .get(cleaned, userId);
    if (clash) return { error: "Username is already taken." };
    nextUsername = cleaned;
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE profiles SET
      username = ?,
      display_name = ?,
      bio = ?,
      location = ?,
      avatar_url = ?,
      is_private = ?,
      updated_at = ?
    WHERE id = ?`
  ).run(
    nextUsername,
    (updates.display_name ?? String(current.display_name)).trim() || nextUsername,
    (updates.bio ?? String(current.bio ?? "")).trim(),
    (updates.location ?? String(current.location ?? "")).trim(),
    updates.avatar_url !== undefined ? updates.avatar_url.trim() : String(current.avatar_url ?? ""),
    updates.is_private !== undefined ? (updates.is_private ? 1 : 0) : Number(current.is_private),
    now,
    userId
  );

  const updated = db.prepare("SELECT * FROM profiles WHERE id = ?").get(userId) as Record<
    string,
    unknown
  >;
  return { profile: rowToProfile(updated, userId) };
}

export async function localListPhotographs(opts: {
  category?: string;
  search?: string;
  sort?: "latest" | "trending";
  viewerId?: string | null;
  authorId?: string;
  featuredOnly?: boolean;
  limit?: number;
}): Promise<Photograph[]> {
  const db = getLocalDb();
  const conditions: string[] = ["p.moderation_status <> 'hidden'"];
  const params: Array<string | number> = [];

  if (opts.category && opts.category !== "All") {
    conditions.push("p.category = ?");
    params.push(opts.category);
  }
  if (opts.authorId) {
    conditions.push("p.user_id = ?");
    params.push(opts.authorId);
  }
  if (opts.featuredOnly) {
    conditions.push("p.is_featured = 1");
  }
  if (opts.search && opts.search.trim()) {
    const q = `%${opts.search.trim().toLowerCase()}%`;
    conditions.push(
      "(LOWER(p.title) LIKE ? OR LOWER(p.description) LIKE ? OR LOWER(p.capture_prompt) LIKE ? OR LOWER(p.location) LIKE ? OR LOWER(pr.username) LIKE ? OR LOWER(pr.display_name) LIKE ?)"
    );
    params.push(q, q, q, q, q, q);
  }

  // Visibility filter
  if (opts.viewerId) {
    conditions.push(`(
      p.visibility = 'public'
      OR p.user_id = ?
      OR (p.visibility = 'followers' AND EXISTS (
        SELECT 1 FROM follows f WHERE f.following_id = p.user_id AND f.follower_id = ?
      ))
    )`);
    params.push(opts.viewerId, opts.viewerId);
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
    FROM photographs p
    JOIN profiles pr ON pr.id = p.user_id
    WHERE ${conditions.join(" AND ")}
    ORDER BY ${orderBy}
    ${limitClause}
  `;

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  return rows.map((r) => hydratePhotograph(r, opts.viewerId));
}

export async function localGetPhotographById(
  id: string,
  viewerId?: string | null
): Promise<Photograph | null> {
  const db = getLocalDb();
  const row = db
    .prepare("SELECT * FROM photographs WHERE id = ? AND moderation_status <> 'hidden'")
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return null;

  const vis = String(row.visibility);
  const ownerId = String(row.user_id);
  if (vis === "private" && viewerId !== ownerId) return null;
  if (vis === "followers" && viewerId !== ownerId) {
    if (!viewerId) return null;
    const isFollower = db
      .prepare("SELECT 1 FROM follows WHERE following_id = ? AND follower_id = ?")
      .get(ownerId, viewerId);
    if (!isFollower) return null;
  }

  return hydratePhotograph(row, viewerId);
}

export async function localCreatePhotograph(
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

  const db = getLocalDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO photographs (
      id, user_id, title, description, image_url, aspect_ratio, category,
      location, date_captured, capture_prompt, personal_meaning, meaning_revealed,
      visibility, is_featured, moderation_status, likes_count, interpretations_count, saves_count,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0, 'approved', 0, 0, 0, ?, ?)`
  ).run(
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
    now
  );

  const row = db.prepare("SELECT * FROM photographs WHERE id = ?").get(id) as Record<
    string,
    unknown
  >;
  return { photograph: hydratePhotograph(row, userId) };
}

export async function localUpdatePhotograph(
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
  const db = getLocalDb();
  const existing = db.prepare("SELECT * FROM photographs WHERE id = ?").get(photoId) as
    | Record<string, unknown>
    | undefined;
  if (!existing) return { error: "Photograph not found.", status: 404 };
  if (String(existing.user_id) !== userId) {
    return { error: "You can only edit your own photographs.", status: 403 };
  }

  const now = new Date().toISOString();
  const wasRevealed = Boolean(existing.meaning_revealed);
  const nextRevealed =
    updates.meaning_revealed !== undefined ? updates.meaning_revealed : wasRevealed;

  db.prepare(
    `UPDATE photographs SET
      title = ?,
      description = ?,
      category = ?,
      location = ?,
      date_captured = ?,
      capture_prompt = ?,
      personal_meaning = ?,
      meaning_revealed = ?,
      visibility = ?,
      updated_at = ?
    WHERE id = ? AND user_id = ?`
  ).run(
    (updates.title ?? String(existing.title)).trim(),
    (updates.description ?? String(existing.description ?? "")).trim(),
    updates.category ?? String(existing.category),
    (updates.location ?? String(existing.location ?? "")).trim(),
    updates.date_captured !== undefined ? updates.date_captured : (existing.date_captured as string | null),
    (updates.capture_prompt ?? String(existing.capture_prompt)).trim(),
    (updates.personal_meaning ?? String(existing.personal_meaning ?? "")).trim(),
    nextRevealed ? 1 : 0,
    updates.visibility ?? String(existing.visibility),
    now,
    photoId,
    userId
  );

  // If the photographer just revealed their meaning, notify interpreters!
  if (!wasRevealed && nextRevealed) {
    const actor = db.prepare("SELECT username FROM profiles WHERE id = ?").get(userId) as {
      username: string;
    };
    const interpreters = db
      .prepare("SELECT DISTINCT user_id FROM interpretations WHERE photograph_id = ? AND user_id <> ?")
      .all(photoId, userId) as Array<{ user_id: string }>;
    const insertNotif = db.prepare(`
      INSERT INTO notifications (id, recipient_id, actor_id, type, photograph_id, interpretation_id, message, is_read, created_at)
      VALUES (?, ?, ?, 'meaning_revealed', ?, NULL, ?, 0, ?)
    `);
    const title = (updates.title ?? String(existing.title)).trim();
    for (const interp of interpreters) {
      insertNotif.run(
        crypto.randomUUID(),
        interp.user_id,
        userId,
        photoId,
        `${actor.username} revealed their personal meaning for "${title}"`,
        now
      );
    }
  }

  const updated = db.prepare("SELECT * FROM photographs WHERE id = ?").get(photoId) as Record<
    string,
    unknown
  >;
  return { photograph: hydratePhotograph(updated, userId) };
}

export async function localDeletePhotograph(
  userId: string,
  photoId: string
): Promise<{ ok: boolean; error?: string; status?: number }> {
  const db = getLocalDb();
  const existing = db.prepare("SELECT user_id FROM photographs WHERE id = ?").get(photoId) as
    | { user_id: string }
    | undefined;
  if (!existing) return { ok: false, error: "Photograph not found.", status: 404 };
  if (existing.user_id !== userId) {
    return { ok: false, error: "You can only delete your own photographs.", status: 403 };
  }
  db.prepare("DELETE FROM photographs WHERE id = ? AND user_id = ?").run(photoId, userId);
  return { ok: true };
}

export async function localListInterpretationsForPhoto(
  photoId: string,
  viewerId?: string | null
): Promise<Interpretation[]> {
  const db = getLocalDb();
  const rows = db
    .prepare(
      `SELECT * FROM interpretations
       WHERE photograph_id = ? AND moderation_status <> 'hidden'
       ORDER BY created_at DESC`
    )
    .all(photoId) as Array<Record<string, unknown>>;

  return rows.map((row) => {
    const id = String(row.id);
    const authorRow = db
      .prepare("SELECT * FROM profiles WHERE id = ?")
      .get(String(row.user_id)) as Record<string, unknown> | undefined;

    const commentRows = db
      .prepare("SELECT * FROM comments WHERE interpretation_id = ? ORDER BY created_at ASC")
      .all(id) as Array<Record<string, unknown>>;

    const comments: CommentItem[] = commentRows.map((c) => {
      const cAuthor = db
        .prepare("SELECT * FROM profiles WHERE id = ?")
        .get(String(c.user_id)) as Record<string, unknown> | undefined;
      return {
        id: String(c.id),
        photograph_id: String(c.photograph_id),
        interpretation_id: c.interpretation_id ? String(c.interpretation_id) : null,
        user_id: String(c.user_id),
        content: String(c.content),
        created_at: String(c.created_at),
        author: cAuthor ? rowToProfile(cAuthor, viewerId) : undefined,
      };
    });

    return {
      id,
      photograph_id: String(row.photograph_id),
      user_id: String(row.user_id),
      content: String(row.content),
      emotion: String(row.emotion),
      moderation_status: String(row.moderation_status) as Interpretation["moderation_status"],
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
      author: authorRow ? rowToProfile(authorRow, viewerId) : undefined,
      comments,
    };
  });
}

export async function localListInterpretationsByUser(userId: string): Promise<Interpretation[]> {
  const db = getLocalDb();
  const rows = db
    .prepare(
      `SELECT i.*, p.title as photo_title, p.image_url as photo_image_url, p.category as photo_category, pr.username as photo_author_username
       FROM interpretations i
       JOIN photographs p ON p.id = i.photograph_id
       JOIN profiles pr ON pr.id = p.user_id
       WHERE i.user_id = ? AND i.moderation_status <> 'hidden' AND p.moderation_status <> 'hidden'
       ORDER BY i.created_at DESC`
    )
    .all(userId) as Array<Record<string, unknown>>;

  return rows.map((row) => ({
    id: String(row.id),
    photograph_id: String(row.photograph_id),
    user_id: String(row.user_id),
    content: String(row.content),
    emotion: String(row.emotion),
    moderation_status: String(row.moderation_status) as Interpretation["moderation_status"],
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    photograph: {
      id: String(row.photograph_id),
      title: String(row.photo_title),
      image_url: String(row.photo_image_url),
      category: String(row.photo_category) as PhotoCategory,
      author_username: String(row.photo_author_username),
    },
  }));
}

export async function localCreateInterpretation(
  userId: string,
  input: { photograph_id: string; content: string; emotion: string }
): Promise<{ interpretation?: Interpretation; error?: string }> {
  const content = input.content.trim();
  if (content.length < 3) {
    return { error: "Please share at least a brief sentence about what you see." };
  }
  const db = getLocalDb();
  const photo = db
    .prepare("SELECT id, user_id, title FROM photographs WHERE id = ?")
    .get(input.photograph_id) as { id: string; user_id: string; title: string } | undefined;
  if (!photo) return { error: "Photograph not found." };

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const emotion = input.emotion.trim() || "Contemplation";

  db.prepare(
    `INSERT INTO interpretations (id, photograph_id, user_id, content, emotion, moderation_status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'approved', ?, ?)`
  ).run(id, input.photograph_id, userId, content, emotion, now, now);

  db.prepare(
    "UPDATE photographs SET interpretations_count = (SELECT COUNT(*) FROM interpretations WHERE photograph_id = ? AND moderation_status <> 'hidden') WHERE id = ?"
  ).run(input.photograph_id, input.photograph_id);

  if (photo.user_id !== userId) {
    const actor = db.prepare("SELECT username FROM profiles WHERE id = ?").get(userId) as {
      username: string;
    };
    db.prepare(
      `INSERT INTO notifications (id, recipient_id, actor_id, type, photograph_id, interpretation_id, message, is_read, created_at)
       VALUES (?, ?, ?, 'interpretation', ?, ?, ?, 0, ?)`
    ).run(
      crypto.randomUUID(),
      photo.user_id,
      userId,
      photo.id,
      id,
      `${actor.username} shared a ${emotion} perspective on "${photo.title}"`,
      now
    );
  }

  const list = await localListInterpretationsForPhoto(input.photograph_id, userId);
  return { interpretation: list.find((item) => item.id === id) };
}

export async function localDeleteInterpretation(
  userId: string,
  interpretationId: string
): Promise<{ ok: boolean; error?: string; status?: number }> {
  const db = getLocalDb();
  const existing = db
    .prepare("SELECT user_id, photograph_id FROM interpretations WHERE id = ?")
    .get(interpretationId) as { user_id: string; photograph_id: string } | undefined;
  if (!existing) return { ok: false, error: "Interpretation not found.", status: 404 };
  if (existing.user_id !== userId) {
    return { ok: false, error: "You can only delete your own interpretations.", status: 403 };
  }
  db.prepare("DELETE FROM interpretations WHERE id = ? AND user_id = ?").run(
    interpretationId,
    userId
  );
  db.prepare(
    "UPDATE photographs SET interpretations_count = (SELECT COUNT(*) FROM interpretations WHERE photograph_id = ? AND moderation_status <> 'hidden') WHERE id = ?"
  ).run(existing.photograph_id, existing.photograph_id);
  return { ok: true };
}

export async function localCreateComment(
  userId: string,
  input: { photograph_id: string; interpretation_id?: string | null; content: string }
): Promise<{ comment?: CommentItem; error?: string }> {
  const content = input.content.trim();
  if (!content) return { error: "Comment cannot be empty." };
  const db = getLocalDb();
  const photo = db
    .prepare("SELECT id, user_id, title FROM photographs WHERE id = ?")
    .get(input.photograph_id) as { id: string; user_id: string; title: string } | undefined;
  if (!photo) return { error: "Photograph not found." };

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    "INSERT INTO comments (id, photograph_id, interpretation_id, user_id, content, created_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(id, input.photograph_id, input.interpretation_id ?? null, userId, content, now);

  let recipientId = photo.user_id;
  if (input.interpretation_id) {
    const interp = db
      .prepare("SELECT user_id FROM interpretations WHERE id = ?")
      .get(input.interpretation_id) as { user_id: string } | undefined;
    if (interp) recipientId = interp.user_id;
  }

  if (recipientId !== userId) {
    const actor = db.prepare("SELECT username FROM profiles WHERE id = ?").get(userId) as {
      username: string;
    };
    db.prepare(
      `INSERT INTO notifications (id, recipient_id, actor_id, type, photograph_id, interpretation_id, message, is_read, created_at)
       VALUES (?, ?, ?, 'comment', ?, ?, ?, 0, ?)`
    ).run(
      crypto.randomUUID(),
      recipientId,
      userId,
      photo.id,
      input.interpretation_id ?? null,
      `${actor.username} replied to an interpretation on "${photo.title}"`,
      now
    );
  }

  const authorRow = db.prepare("SELECT * FROM profiles WHERE id = ?").get(userId) as Record<
    string,
    unknown
  >;
  return {
    comment: {
      id,
      photograph_id: input.photograph_id,
      interpretation_id: input.interpretation_id ?? null,
      user_id: userId,
      content,
      created_at: now,
      author: rowToProfile(authorRow, userId),
    },
  };
}

export async function localToggleLike(
  userId: string,
  photographId: string
): Promise<{ liked: boolean; likes_count: number; error?: string }> {
  const db = getLocalDb();
  const photo = db
    .prepare("SELECT id, user_id, title FROM photographs WHERE id = ?")
    .get(photographId) as { id: string; user_id: string; title: string } | undefined;
  if (!photo) return { liked: false, likes_count: 0, error: "Photograph not found." };

  const existing = db
    .prepare("SELECT id FROM likes WHERE photograph_id = ? AND user_id = ?")
    .get(photographId, userId) as { id: string } | undefined;

  let liked = false;
  if (existing) {
    db.prepare("DELETE FROM likes WHERE id = ?").run(existing.id);
  } else {
    const now = new Date().toISOString();
    db.prepare("INSERT INTO likes (id, photograph_id, user_id, created_at) VALUES (?, ?, ?, ?)").run(
      crypto.randomUUID(),
      photographId,
      userId,
      now
    );
    liked = true;
    if (photo.user_id !== userId) {
      const actor = db.prepare("SELECT username FROM profiles WHERE id = ?").get(userId) as {
        username: string;
      };
      db.prepare(
        `INSERT INTO notifications (id, recipient_id, actor_id, type, photograph_id, interpretation_id, message, is_read, created_at)
         VALUES (?, ?, ?, 'like', ?, NULL, ?, 0, ?)`
      ).run(
        crypto.randomUUID(),
        photo.user_id,
        userId,
        photo.id,
        `${actor.username} resonated with "${photo.title}"`,
        now
      );
    }
  }

  db.prepare(
    "UPDATE photographs SET likes_count = (SELECT COUNT(*) FROM likes WHERE photograph_id = ?) WHERE id = ?"
  ).run(photographId, photographId);
  const countRow = db
    .prepare("SELECT likes_count FROM photographs WHERE id = ?")
    .get(photographId) as { likes_count: number };

  return { liked, likes_count: countRow.likes_count };
}

export async function localToggleFollow(
  followerId: string,
  followingId: string
): Promise<{ following: boolean; followers_count: number; error?: string }> {
  if (followerId === followingId) {
    return { following: false, followers_count: 0, error: "You cannot follow yourself." };
  }
  const db = getLocalDb();
  const existing = db
    .prepare("SELECT id FROM follows WHERE follower_id = ? AND following_id = ?")
    .get(followerId, followingId) as { id: string } | undefined;

  let following = false;
  if (existing) {
    db.prepare("DELETE FROM follows WHERE id = ?").run(existing.id);
  } else {
    const now = new Date().toISOString();
    db.prepare(
      "INSERT INTO follows (id, follower_id, following_id, created_at) VALUES (?, ?, ?, ?)"
    ).run(crypto.randomUUID(), followerId, followingId, now);
    following = true;

    const actor = db.prepare("SELECT username FROM profiles WHERE id = ?").get(followerId) as {
      username: string;
    };
    db.prepare(
      `INSERT INTO notifications (id, recipient_id, actor_id, type, photograph_id, interpretation_id, message, is_read, created_at)
       VALUES (?, ?, ?, 'follow', NULL, NULL, ?, 0, ?)`
    ).run(
      crypto.randomUUID(),
      followingId,
      followerId,
      `${actor.username} started following your perspective`,
      now
    );
  }

  const countRow = db
    .prepare("SELECT COUNT(*) as c FROM follows WHERE following_id = ?")
    .get(followingId) as { c: number };
  return { following, followers_count: countRow.c };
}

export async function localGetUserCollections(userId: string): Promise<Collection[]> {
  const db = getLocalDb();
  const rows = db
    .prepare("SELECT * FROM collections WHERE user_id = ? ORDER BY created_at ASC")
    .all(userId) as Array<Record<string, unknown>>;

  return rows.map((c) => {
    const cid = String(c.id);
    const countRow = db
      .prepare("SELECT COUNT(*) as c FROM collection_items WHERE collection_id = ?")
      .get(cid) as { c: number };
    return {
      id: cid,
      user_id: String(c.user_id),
      name: String(c.name),
      description: String(c.description ?? ""),
      is_private: Boolean(c.is_private),
      created_at: String(c.created_at),
      items_count: countRow.c,
    };
  });
}

export async function localCreateCollection(
  userId: string,
  input: { name: string; description?: string; is_private?: boolean }
): Promise<{ collection?: Collection; error?: string }> {
  const name = input.name.trim();
  if (!name) return { error: "Collection name is required." };
  const db = getLocalDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    "INSERT INTO collections (id, user_id, name, description, is_private, created_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(id, userId, name, (input.description ?? "").trim(), input.is_private ? 1 : 0, now);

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

export async function localToggleSavePhotograph(
  userId: string,
  photographId: string,
  collectionId?: string
): Promise<{ saved: boolean; saves_count: number; collection_id?: string; error?: string }> {
  const db = getLocalDb();
  const photo = db
    .prepare("SELECT id, user_id, title FROM photographs WHERE id = ?")
    .get(photographId) as { id: string; user_id: string; title: string } | undefined;
  if (!photo) return { saved: false, saves_count: 0, error: "Photograph not found." };

  let targetCollectionId = collectionId;
  if (!targetCollectionId) {
    let defaultCol = db
      .prepare("SELECT id FROM collections WHERE user_id = ? ORDER BY created_at ASC LIMIT 1")
      .get(userId) as { id: string } | undefined;
    if (!defaultCol) {
      const newId = crypto.randomUUID();
      db.prepare(
        "INSERT INTO collections (id, user_id, name, description, is_private, created_at) VALUES (?, ?, 'Saved Moments', 'Photographs that stayed with me.', 0, ?)"
      ).run(newId, userId, new Date().toISOString());
      defaultCol = { id: newId };
    }
    targetCollectionId = defaultCol.id;
  }

  const existing = db
    .prepare("SELECT id FROM collection_items WHERE collection_id = ? AND photograph_id = ?")
    .get(targetCollectionId, photographId) as { id: string } | undefined;

  let saved = false;
  if (existing) {
    db.prepare("DELETE FROM collection_items WHERE id = ?").run(existing.id);
  } else {
    const now = new Date().toISOString();
    db.prepare(
      "INSERT INTO collection_items (id, collection_id, photograph_id, user_id, created_at) VALUES (?, ?, ?, ?, ?)"
    ).run(crypto.randomUUID(), targetCollectionId, photographId, userId, now);
    saved = true;

    if (photo.user_id !== userId) {
      const actor = db.prepare("SELECT username FROM profiles WHERE id = ?").get(userId) as {
        username: string;
      };
      db.prepare(
        `INSERT INTO notifications (id, recipient_id, actor_id, type, photograph_id, interpretation_id, message, is_read, created_at)
         VALUES (?, ?, ?, 'save', ?, NULL, ?, 0, ?)`
      ).run(
        crypto.randomUUID(),
        photo.user_id,
        userId,
        photo.id,
        `${actor.username} saved "${photo.title}" to a collection`,
        now
      );
    }
  }

  db.prepare(
    "UPDATE photographs SET saves_count = (SELECT COUNT(DISTINCT user_id) FROM collection_items WHERE photograph_id = ?) WHERE id = ?"
  ).run(photographId, photographId);
  const countRow = db
    .prepare("SELECT saves_count FROM photographs WHERE id = ?")
    .get(photographId) as { saves_count: number };

  const anySaved = Boolean(
    db
      .prepare("SELECT 1 FROM collection_items WHERE photograph_id = ? AND user_id = ?")
      .get(photographId, userId)
  );

  return {
    saved: collectionId ? saved : anySaved,
    saves_count: countRow.saves_count,
    collection_id: targetCollectionId,
  };
}

export async function localGetSavedPhotographs(
  userId: string,
  viewerId?: string | null
): Promise<Photograph[]> {
  const db = getLocalDb();
  const rows = db
    .prepare(
      `SELECT DISTINCT p.*
       FROM collection_items ci
       JOIN photographs p ON p.id = ci.photograph_id
       WHERE ci.user_id = ? AND p.moderation_status <> 'hidden'
       ORDER BY ci.created_at DESC`
    )
    .all(userId) as Array<Record<string, unknown>>;
  return rows.map((r) => hydratePhotograph(r, viewerId));
}

export async function localGetFollowLists(
  profileId: string,
  viewerId?: string | null
): Promise<{ followers: Profile[]; following: Profile[] }> {
  const db = getLocalDb();
  const followerRows = db
    .prepare(
      `SELECT pr.* FROM follows f JOIN profiles pr ON pr.id = f.follower_id
       WHERE f.following_id = ? ORDER BY f.created_at DESC`
    )
    .all(profileId) as Array<Record<string, unknown>>;

  const followingRows = db
    .prepare(
      `SELECT pr.* FROM follows f JOIN profiles pr ON pr.id = f.following_id
       WHERE f.follower_id = ? ORDER BY f.created_at DESC`
    )
    .all(profileId) as Array<Record<string, unknown>>;

  return {
    followers: followerRows.map((r) => rowToProfile(r, viewerId)),
    following: followingRows.map((r) => rowToProfile(r, viewerId)),
  };
}

export async function localGetNotifications(userId: string): Promise<NotificationItem[]> {
  const db = getLocalDb();
  const rows = db
    .prepare("SELECT * FROM notifications WHERE recipient_id = ? ORDER BY created_at DESC LIMIT 40")
    .all(userId) as Array<Record<string, unknown>>;

  return rows.map((r) => {
    const actorRow = db
      .prepare("SELECT * FROM profiles WHERE id = ?")
      .get(String(r.actor_id)) as Record<string, unknown> | undefined;
    const photoRow = r.photograph_id
      ? (db
          .prepare("SELECT id, title, image_url FROM photographs WHERE id = ?")
          .get(String(r.photograph_id)) as { id: string; title: string; image_url: string } | undefined)
      : undefined;

    return {
      id: String(r.id),
      recipient_id: String(r.recipient_id),
      actor_id: String(r.actor_id),
      type: String(r.type) as NotificationItem["type"],
      photograph_id: r.photograph_id ? String(r.photograph_id) : null,
      interpretation_id: r.interpretation_id ? String(r.interpretation_id) : null,
      message: String(r.message),
      is_read: Boolean(r.is_read),
      created_at: String(r.created_at),
      actor: actorRow ? rowToProfile(actorRow, userId) : undefined,
      photograph: photoRow ?? null,
    };
  });
}

export async function localMarkNotificationsRead(
  userId: string,
  notificationId?: string
): Promise<void> {
  const db = getLocalDb();
  if (notificationId) {
    db.prepare("UPDATE notifications SET is_read = 1 WHERE id = ? AND recipient_id = ?").run(
      notificationId,
      userId
    );
  } else {
    db.prepare("UPDATE notifications SET is_read = 1 WHERE recipient_id = ?").run(userId);
  }
}

export async function localCreateReport(
  reporterId: string,
  input: {
    target_type: "photograph" | "interpretation" | "comment" | "profile";
    target_id: string;
    reason: string;
    details?: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  if (!input.reason.trim()) return { ok: false, error: "Please select a reason." };
  const db = getLocalDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    "INSERT INTO reports (id, reporter_id, target_type, target_id, reason, details, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'open', ?)"
  ).run(
    id,
    reporterId,
    input.target_type,
    input.target_id,
    input.reason.trim(),
    (input.details ?? "").trim(),
    now
  );

  // Flag target for moderation review
  if (input.target_type === "photograph") {
    db.prepare("UPDATE photographs SET moderation_status = 'flagged' WHERE id = ?").run(
      input.target_id
    );
  } else if (input.target_type === "interpretation") {
    db.prepare("UPDATE interpretations SET moderation_status = 'flagged' WHERE id = ?").run(
      input.target_id
    );
  }

  return { ok: true };
}
