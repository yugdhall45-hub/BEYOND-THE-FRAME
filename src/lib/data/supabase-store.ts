import { createSupabaseServerClient } from "@/lib/supabase/server";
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

async function getSupabaseOrThrow() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

export async function supaGetCurrentUser(): Promise<Profile | null> {
  const supabase = await getSupabaseOrThrow();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  if (!data) return null;
  return supaEnrichProfile(data, user.id);
}

async function supaEnrichProfile(
  row: Record<string, unknown>,
  viewerId?: string | null
): Promise<Profile> {
  const supabase = await getSupabaseOrThrow();
  const id = String(row.id);

  const [followersRes, followingRes, photosRes, interpsRes] = await Promise.all([
    supabase.from("follows").select("id", { count: "exact", head: true }).eq("following_id", id),
    supabase.from("follows").select("id", { count: "exact", head: true }).eq("follower_id", id),
    supabase
      .from("photographs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", id)
      .neq("moderation_status", "hidden"),
    supabase
      .from("interpretations")
      .select("id", { count: "exact", head: true })
      .eq("user_id", id)
      .neq("moderation_status", "hidden"),
  ]);

  let isFollowing = false;
  if (viewerId && viewerId !== id) {
    const { data: f } = await supabase
      .from("follows")
      .select("id")
      .eq("follower_id", viewerId)
      .eq("following_id", id)
      .maybeSingle();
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
    followers_count: followersRes.count ?? 0,
    following_count: followingRes.count ?? 0,
    photographs_count: photosRes.count ?? 0,
    interpretations_count: interpsRes.count ?? 0,
    is_following: isFollowing,
  };
}

export async function supaRegisterUser(input: {
  email: string;
  password: string;
  username: string;
  display_name: string;
  bio?: string;
  avatar_url?: string;
}): Promise<{ user?: Profile; error?: string }> {
  const supabase = await getSupabaseOrThrow();
  const username = input.username.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, "");
  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      data: {
        username,
        display_name: input.display_name.trim() || username,
        avatar_url: input.avatar_url ?? "",
      },
    },
  });
  if (error) return { error: error.message };
  if (!data.user) return { error: "Check your email to confirm your account." };

  if (input.bio?.trim()) {
    await supabase
      .from("profiles")
      .update({ bio: input.bio.trim() })
      .eq("id", data.user.id);
  }

  const profile = await supaGetCurrentUser();
  return { user: profile ?? undefined };
}

export async function supaLoginUser(input: {
  email: string;
  password: string;
}): Promise<{ user?: Profile; error?: string }> {
  const supabase = await getSupabaseOrThrow();
  const { error } = await supabase.auth.signInWithPassword({
    email: input.email.trim(),
    password: input.password,
  });
  if (error) return { error: error.message };
  const profile = await supaGetCurrentUser();
  return { user: profile ?? undefined };
}

export async function supaLogoutUser(): Promise<void> {
  const supabase = await getSupabaseOrThrow();
  await supabase.auth.signOut();
}

export async function supaRequestPasswordReset(
  email: string
): Promise<{ ok: boolean; message: string }> {
  const supabase = await getSupabaseOrThrow();
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
  if (error) return { ok: false, message: error.message };
  return { ok: true, message: "Password reset email sent. Please check your inbox." };
}

export async function supaGetProfileByUsername(
  username: string,
  viewerId?: string | null
): Promise<Profile | null> {
  const supabase = await getSupabaseOrThrow();
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .ilike("username", username)
    .maybeSingle();
  if (!data) return null;
  return supaEnrichProfile(data, viewerId);
}

export async function supaUpdateProfile(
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
  const supabase = await getSupabaseOrThrow();
  const { data, error } = await supabase
    .from("profiles")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", userId)
    .select("*")
    .single();
  if (error) return { error: error.message };
  return { profile: await supaEnrichProfile(data, userId) };
}

export async function supaListPhotographs(opts: {
  category?: string;
  search?: string;
  sort?: "latest" | "trending";
  viewerId?: string | null;
  authorId?: string;
  featuredOnly?: boolean;
  limit?: number;
}): Promise<Photograph[]> {
  const supabase = await getSupabaseOrThrow();
  let query = supabase
    .from("photographs")
    .select("*, author:profiles(*)")
    .neq("moderation_status", "hidden");

  if (opts.category && opts.category !== "All") {
    query = query.eq("category", opts.category);
  }
  if (opts.authorId) {
    query = query.eq("user_id", opts.authorId);
  }
  if (opts.featuredOnly) {
    query = query.eq("is_featured", true);
  }
  if (opts.search && opts.search.trim()) {
    const q = opts.search.trim();
    query = query.or(
      `title.ilike.%${q}%,description.ilike.%${q}%,capture_prompt.ilike.%${q}%,location.ilike.%${q}%`
    );
  }
  if (opts.sort === "trending") {
    query = query
      .order("interpretations_count", { ascending: false })
      .order("likes_count", { ascending: false });
  } else {
    query = query.order("created_at", { ascending: false });
  }
  if (opts.limit) {
    query = query.limit(opts.limit);
  }

  const { data } = await query;
  if (!data) return [];
  return data.map((row) => maskPhotoForViewer(row as Record<string, unknown>, opts.viewerId));
}

function maskPhotoForViewer(
  row: Record<string, unknown>,
  viewerId?: string | null
): Photograph {
  const isOwner = viewerId && String(row.user_id) === viewerId;
  const revealed = Boolean(row.meaning_revealed);
  return {
    ...(row as unknown as Photograph),
    personal_meaning: revealed || isOwner ? String(row.personal_meaning ?? "") : "",
  };
}

export async function supaGetPhotographById(
  id: string,
  viewerId?: string | null
): Promise<Photograph | null> {
  const supabase = await getSupabaseOrThrow();
  const { data } = await supabase
    .from("photographs")
    .select("*, author:profiles(*)")
    .eq("id", id)
    .neq("moderation_status", "hidden")
    .maybeSingle();
  if (!data) return null;

  const base = maskPhotoForViewer(data as Record<string, unknown>, viewerId);
  if (viewerId) {
    const [likeRes, saveRes, interpRes] = await Promise.all([
      supabase
        .from("likes")
        .select("id")
        .eq("photograph_id", id)
        .eq("user_id", viewerId)
        .maybeSingle(),
      supabase
        .from("collection_items")
        .select("collection_id")
        .eq("photograph_id", id)
        .eq("user_id", viewerId),
      supabase
        .from("interpretations")
        .select("id")
        .eq("photograph_id", id)
        .eq("user_id", viewerId)
        .maybeSingle(),
    ]);
    base.viewer_has_liked = Boolean(likeRes.data);
    base.viewer_saved_collection_ids = (saveRes.data ?? []).map((r) => String(r.collection_id));
    base.viewer_has_saved = base.viewer_saved_collection_ids.length > 0;
    base.viewer_has_interpreted = Boolean(interpRes.data);
  }
  return base;
}

export async function supaCreatePhotograph(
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
  const supabase = await getSupabaseOrThrow();
  const { data, error } = await supabase
    .from("photographs")
    .insert({
      user_id: userId,
      title: input.title.trim(),
      description: input.description.trim(),
      image_url: input.image_url.trim(),
      aspect_ratio: input.aspect_ratio || "4/5",
      category: input.category,
      location: (input.location ?? "").trim(),
      date_captured: input.date_captured || null,
      capture_prompt: input.capture_prompt.trim(),
      personal_meaning: (input.personal_meaning ?? "").trim(),
      visibility: input.visibility || "public",
    })
    .select("*, author:profiles(*)")
    .single();
  if (error) return { error: error.message };
  return { photograph: data as unknown as Photograph };
}

export async function supaUpdatePhotograph(
  userId: string,
  photoId: string,
  updates: Record<string, unknown>
): Promise<{ photograph?: Photograph; error?: string; status?: number }> {
  const supabase = await getSupabaseOrThrow();
  const { data: existing } = await supabase
    .from("photographs")
    .select("user_id")
    .eq("id", photoId)
    .maybeSingle();
  if (!existing) return { error: "Photograph not found.", status: 404 };
  if (existing.user_id !== userId) {
    return { error: "You can only edit your own photographs.", status: 403 };
  }

  const { data, error } = await supabase
    .from("photographs")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", photoId)
    .eq("user_id", userId)
    .select("*, author:profiles(*)")
    .single();
  if (error) return { error: error.message, status: 400 };
  return { photograph: data as unknown as Photograph };
}

export async function supaDeletePhotograph(
  userId: string,
  photoId: string
): Promise<{ ok: boolean; error?: string; status?: number }> {
  const supabase = await getSupabaseOrThrow();
  const { data: existing } = await supabase
    .from("photographs")
    .select("user_id")
    .eq("id", photoId)
    .maybeSingle();
  if (!existing) return { ok: false, error: "Photograph not found.", status: 404 };
  if (existing.user_id !== userId) {
    return { ok: false, error: "You can only delete your own photographs.", status: 403 };
  }
  const { error } = await supabase
    .from("photographs")
    .delete()
    .eq("id", photoId)
    .eq("user_id", userId);
  if (error) return { ok: false, error: error.message, status: 400 };
  return { ok: true };
}

export async function supaListInterpretationsForPhoto(
  photoId: string
): Promise<Interpretation[]> {
  const supabase = await getSupabaseOrThrow();
  const { data } = await supabase
    .from("interpretations")
    .select("*, author:profiles(*), comments(*, author:profiles(*))")
    .eq("photograph_id", photoId)
    .neq("moderation_status", "hidden")
    .order("created_at", { ascending: false });
  return (data ?? []) as unknown as Interpretation[];
}

export async function supaListInterpretationsByUser(userId: string): Promise<Interpretation[]> {
  const supabase = await getSupabaseOrThrow();
  const { data } = await supabase
    .from("interpretations")
    .select("*, photograph:photographs(id, title, image_url, category)")
    .eq("user_id", userId)
    .neq("moderation_status", "hidden")
    .order("created_at", { ascending: false });
  return (data ?? []) as unknown as Interpretation[];
}

export async function supaCreateInterpretation(
  userId: string,
  input: { photograph_id: string; content: string; emotion: string }
): Promise<{ interpretation?: Interpretation; error?: string }> {
  const supabase = await getSupabaseOrThrow();
  const { data, error } = await supabase
    .from("interpretations")
    .insert({
      photograph_id: input.photograph_id,
      user_id: userId,
      content: input.content.trim(),
      emotion: input.emotion.trim() || "Contemplation",
    })
    .select("*, author:profiles(*)")
    .single();
  if (error) return { error: error.message };
  return { interpretation: { ...(data as unknown as Interpretation), comments: [] } };
}

export async function supaDeleteInterpretation(
  userId: string,
  interpretationId: string
): Promise<{ ok: boolean; error?: string; status?: number }> {
  const supabase = await getSupabaseOrThrow();
  const { data: existing } = await supabase
    .from("interpretations")
    .select("user_id")
    .eq("id", interpretationId)
    .maybeSingle();
  if (!existing) return { ok: false, error: "Not found.", status: 404 };
  if (existing.user_id !== userId) return { ok: false, error: "Forbidden.", status: 403 };
  await supabase.from("interpretations").delete().eq("id", interpretationId).eq("user_id", userId);
  return { ok: true };
}

export async function supaCreateComment(
  userId: string,
  input: { photograph_id: string; interpretation_id?: string | null; content: string }
): Promise<{ comment?: CommentItem; error?: string }> {
  const supabase = await getSupabaseOrThrow();
  const { data, error } = await supabase
    .from("comments")
    .insert({
      photograph_id: input.photograph_id,
      interpretation_id: input.interpretation_id ?? null,
      user_id: userId,
      content: input.content.trim(),
    })
    .select("*, author:profiles(*)")
    .single();
  if (error) return { error: error.message };
  return { comment: data as unknown as CommentItem };
}

export async function supaToggleLike(
  userId: string,
  photographId: string
): Promise<{ liked: boolean; likes_count: number }> {
  const supabase = await getSupabaseOrThrow();
  const { data: existing } = await supabase
    .from("likes")
    .select("id")
    .eq("photograph_id", photographId)
    .eq("user_id", userId)
    .maybeSingle();

  let liked = false;
  if (existing) {
    await supabase.from("likes").delete().eq("id", existing.id);
  } else {
    await supabase.from("likes").insert({ photograph_id: photographId, user_id: userId });
    liked = true;
  }

  const { count } = await supabase
    .from("likes")
    .select("id", { count: "exact", head: true })
    .eq("photograph_id", photographId);
  await supabase
    .from("photographs")
    .update({ likes_count: count ?? 0 })
    .eq("id", photographId);
  return { liked, likes_count: count ?? 0 };
}

export async function supaToggleFollow(
  followerId: string,
  followingId: string
): Promise<{ following: boolean; followers_count: number }> {
  const supabase = await getSupabaseOrThrow();
  const { data: existing } = await supabase
    .from("follows")
    .select("id")
    .eq("follower_id", followerId)
    .eq("following_id", followingId)
    .maybeSingle();

  let following = false;
  if (existing) {
    await supabase.from("follows").delete().eq("id", existing.id);
  } else {
    await supabase.from("follows").insert({ follower_id: followerId, following_id: followingId });
    following = true;
  }

  const { count } = await supabase
    .from("follows")
    .select("id", { count: "exact", head: true })
    .eq("following_id", followingId);
  return { following, followers_count: count ?? 0 };
}

export async function supaGetUserCollections(userId: string): Promise<Collection[]> {
  const supabase = await getSupabaseOrThrow();
  const { data } = await supabase
    .from("collections")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  return (data ?? []) as unknown as Collection[];
}

export async function supaCreateCollection(
  userId: string,
  input: { name: string; description?: string; is_private?: boolean }
): Promise<{ collection?: Collection; error?: string }> {
  const supabase = await getSupabaseOrThrow();
  const { data, error } = await supabase
    .from("collections")
    .insert({
      user_id: userId,
      name: input.name.trim(),
      description: (input.description ?? "").trim(),
      is_private: Boolean(input.is_private),
    })
    .select("*")
    .single();
  if (error) return { error: error.message };
  return { collection: data as unknown as Collection };
}

export async function supaToggleSavePhotograph(
  userId: string,
  photographId: string,
  collectionId?: string
): Promise<{ saved: boolean; saves_count: number; collection_id?: string }> {
  const supabase = await getSupabaseOrThrow();
  let targetCollectionId = collectionId;
  if (!targetCollectionId) {
    const { data: cols } = await supabase
      .from("collections")
      .select("id")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .limit(1);
    targetCollectionId = cols?.[0]?.id;
    if (!targetCollectionId) {
      const created = await supaCreateCollection(userId, { name: "Saved Moments" });
      targetCollectionId = created.collection?.id;
    }
  }
  if (!targetCollectionId) return { saved: false, saves_count: 0 };

  const { data: existing } = await supabase
    .from("collection_items")
    .select("id")
    .eq("collection_id", targetCollectionId)
    .eq("photograph_id", photographId)
    .maybeSingle();

  let saved = false;
  if (existing) {
    await supabase.from("collection_items").delete().eq("id", existing.id);
  } else {
    await supabase
      .from("collection_items")
      .insert({ collection_id: targetCollectionId, photograph_id: photographId, user_id: userId });
    saved = true;
  }

  const { count } = await supabase
    .from("collection_items")
    .select("id", { count: "exact", head: true })
    .eq("photograph_id", photographId);
  await supabase
    .from("photographs")
    .update({ saves_count: count ?? 0 })
    .eq("id", photographId);
  return { saved, saves_count: count ?? 0, collection_id: targetCollectionId };
}

export async function supaGetSavedPhotographs(userId: string): Promise<Photograph[]> {
  const supabase = await getSupabaseOrThrow();
  const { data } = await supabase
    .from("collection_items")
    .select("photograph:photographs(*, author:profiles(*))")
    .eq("user_id", userId);
  return (data ?? [])
    .map((r) => (r as unknown as { photograph: Photograph }).photograph)
    .filter(Boolean);
}

export async function supaGetFollowLists(
  profileId: string
): Promise<{ followers: Profile[]; following: Profile[] }> {
  const supabase = await getSupabaseOrThrow();
  const [f1, f2] = await Promise.all([
    supabase.from("follows").select("follower:profiles!follows_follower_id_fkey(*)").eq("following_id", profileId),
    supabase.from("follows").select("following:profiles!follows_following_id_fkey(*)").eq("follower_id", profileId),
  ]);
  return {
    followers: (f1.data ?? []).map((r) => (r as unknown as { follower: Profile }).follower),
    following: (f2.data ?? []).map((r) => (r as unknown as { following: Profile }).following),
  };
}

export async function supaGetNotifications(userId: string): Promise<NotificationItem[]> {
  const supabase = await getSupabaseOrThrow();
  const { data } = await supabase
    .from("notifications")
    .select("*, actor:profiles!notifications_actor_id_fkey(*), photograph:photographs(id, title, image_url)")
    .eq("recipient_id", userId)
    .order("created_at", { ascending: false })
    .limit(40);
  return (data ?? []) as unknown as NotificationItem[];
}

export async function supaMarkNotificationsRead(
  userId: string,
  notificationId?: string
): Promise<void> {
  const supabase = await getSupabaseOrThrow();
  let query = supabase.from("notifications").update({ is_read: true }).eq("recipient_id", userId);
  if (notificationId) query = query.eq("id", notificationId);
  await query;
}

export async function supaCreateReport(
  reporterId: string,
  input: {
    target_type: "photograph" | "interpretation" | "comment" | "profile";
    target_id: string;
    reason: string;
    details?: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  const supabase = await getSupabaseOrThrow();
  const { error } = await supabase.from("reports").insert({
    reporter_id: reporterId,
    target_type: input.target_type,
    target_id: input.target_id,
    reason: input.reason,
    details: input.details ?? "",
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
