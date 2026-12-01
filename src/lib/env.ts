export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function isPostgresConfigured(): boolean {
  const dbUrl = process.env.DATABASE_URL?.trim();
  return Boolean(dbUrl && (dbUrl.startsWith("postgres://") || dbUrl.startsWith("postgresql://")));
}

export function isRemoteBackendConfigured(): boolean {
  const backendUrl = process.env.BACKEND_URL?.trim();
  return Boolean(backendUrl && (backendUrl.startsWith("http://") || backendUrl.startsWith("https://")));
}

export function getRemoteBackendUrl(): string {
  return (process.env.BACKEND_URL?.trim() || "").replace(/\/+$/, "");
}

export function getSessionSecret(): string {
  return (
    process.env.BTF_SESSION_SECRET?.trim() ||
    "beyond-the-frame-editorial-local-secret-v1"
  );
}
