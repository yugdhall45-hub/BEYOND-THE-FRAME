"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next") || "/dashboard";
  const { refreshSession, mode } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitLogin = async (targetEmail: string, targetPassword: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed.");
      } else {
        await refreshSession();
        router.push(nextUrl);
        router.refresh();
      }
    } catch {
      setError("Network error signing in.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitLogin(email, password);
  };

  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 py-16 sm:py-24">
      <div className="border border-[#ddd4c6] bg-[#faf8f4] p-8 sm:p-10 space-y-8 shadow-xs">
        <div className="space-y-2 text-center">
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#8c6d46]">
            BEYOND THE FRAME
          </p>
          <h1 className="font-editorial text-4xl text-[#141311]">Welcome Back</h1>
          <p className="text-xs text-[#6f6b63]">
            Sign in to share photographs and read how others see your frames.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="login-email"
              className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-2"
            >
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-4 py-3 text-sm focus:outline-none focus:border-[#141311]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label
                htmlFor="login-password"
                className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63]"
              >
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-[11px] text-[#8c6d46] hover:text-[#141311] underline"
              >
                Forgot password?
              </Link>
            </div>
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-4 py-3 text-sm focus:outline-none focus:border-[#141311]"
            />
          </div>

          {error && (
            <p className="text-xs text-red-800 bg-red-50 border border-red-200 p-3">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 bg-[#141311] text-[#faf8f4] py-3.5 text-xs uppercase tracking-[0.16em] hover:bg-[#2a2824] disabled:opacity-50 cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{loading ? "Signing In..." : "Sign In"}</span>
          </button>
        </form>

        {mode !== "supabase" && (
          <div className="border-t border-[#ddd4c6] pt-6 space-y-3">
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] text-center">
              Quick Demo Access (Curated Photographer)
            </p>
            <button
              type="button"
              disabled={loading}
              onClick={() => submitLogin("elena@beyondtheframe.art", "beyondtheframe")}
              className="w-full border border-[#cfc5b4] bg-[#f1ebe0]/60 hover:bg-[#f1ebe0] py-2.5 text-xs text-[#141311] transition-colors cursor-pointer"
            >
              Sign in as Elena Vance (@elena_vance)
            </button>
          </div>
        )}

        <p className="text-center text-xs text-[#6f6b63]">
          New to BEYOND THE FRAME?{" "}
          <Link href="/register" className="text-[#141311] font-medium underline">
            Create your profile
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-md mx-auto px-4 py-24 text-center text-xs text-[#6f6b63]">
          Loading...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
