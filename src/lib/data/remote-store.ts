import { cookies } from "next/headers";
import { getRemoteBackendUrl } from "@/lib/env";
import type {
  Collection,
  Interpretation,
  NotificationItem,
  Photograph,
  Profile,
} from "@/lib/types";

async function remoteFetch<T>(path: string): Promise<T | null> {
  const base = getRemoteBackendUrl();
  if (!base) return null;
  const cookieStore = await cookies();
  const cookieHeader = cookieStore
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");

  const res = await fetch(`${base}${path}`, {
    headers: cookieHeader ? { Cookie: cookieHeader } : undefined,
    cache: "no-store",
  });
  if (!res.ok) return null;
  return (await res.json()) as T;
}

export async function remoteGetCurrentUser(): Promise<Profile | null> {
  const data = await remoteFetch<{ user: Profile | null }>("/api/auth/session");
  return data?.user ?? null;
}

export async function remoteListPhotographs(opts: {
  category?: string;
  search?: string;
  sort?: "latest" | "trending";
  authorId?: string;
  featuredOnly?: boolean;
  limit?: number;
}): Promise<Photograph[]> {
  const params = new URLSearchParams();
  if (opts.category && opts.category !== "All") params.set("category", opts.category);
  if (opts.search) params.set("search", opts.search);
  if (opts.sort) params.set("sort", opts.sort);
  if (opts.authorId) params.set("authorId", opts.authorId);
  if (opts.featuredOnly) params.set("featured", "true");
  if (opts.limit) params.set("limit", String(opts.limit));
  const data = await remoteFetch<{ photographs: Photograph[] }>(
    `/api/photographs?${params.toString()}`
  );
  return data?.photographs ?? [];
}

export async function remoteGetPhotographById(id: string): Promise<{
  photograph: Photograph | null;
  interpretations: Interpretation[];
}> {
  const data = await remoteFetch<{
    photograph: Photograph;
    interpretations: Interpretation[];
  }>(`/api/photographs/${encodeURIComponent(id)}`);
  return {
    photograph: data?.photograph ?? null,
    interpretations: data?.interpretations ?? [],
  };
}

export async function remoteGetProfileBundle(username: string): Promise<{
  profile: Profile | null;
  photographs: Photograph[];
  interpretations: Interpretation[];
  saved: Photograph[];
  followers: Profile[];
  following: Profile[];
}> {
  const data = await remoteFetch<{
    profile: Profile;
    photographs: Photograph[];
    interpretations: Interpretation[];
    saved: Photograph[];
    followers: Profile[];
    following: Profile[];
  }>(`/api/profiles/${encodeURIComponent(username)}`);
  return {
    profile: data?.profile ?? null,
    photographs: data?.photographs ?? [],
    interpretations: data?.interpretations ?? [],
    saved: data?.saved ?? [],
    followers: data?.followers ?? [],
    following: data?.following ?? [],
  };
}

export async function remoteGetUserCollections(): Promise<Collection[]> {
  const data = await remoteFetch<{ collections: Collection[] }>("/api/collections");
  return data?.collections ?? [];
}

export async function remoteGetNotifications(): Promise<NotificationItem[]> {
  const data = await remoteFetch<{ notifications: NotificationItem[] }>("/api/notifications");
  return data?.notifications ?? [];
}

export async function remoteGetDashboardBundle(): Promise<{
  photos: Photograph[];
  interpretations: Interpretation[];
  saved: Photograph[];
  collections: Collection[];
  followers: Profile[];
  following: Profile[];
  notifications: NotificationItem[];
} | null> {
  return remoteFetch("/api/dashboard");
}
