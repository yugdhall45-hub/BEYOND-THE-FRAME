"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, Loader2 } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Avatar } from "@/components/ui/Avatar";

export default function RegisterPage() {
  const router = useRouter();
  const { refreshSession } = useAuth();

  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAvatarUpload = async (file: File) => {
    setUploadingAvatar(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("bucket", "avatars");
      formData.append("context", "register");
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not upload profile photo.");
      } else {
        setAvatarUrl(data.url);
      }
    } catch {
      setError("Failed to upload profile photo.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: displayName,
          username,
          email,
          password,
          bio,
          avatar_url: avatarUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create account.");
      } else {
        await refreshSession();
        router.push("/dashboard");
        router.refresh();
      }
    } catch {
      setError("Network error during registration.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-14 sm:py-20">
      <div className="border border-[#ddd4c6] bg-[#faf8f4] p-8 sm:p-10 space-y-8 shadow-xs">
        <div className="space-y-2 text-center">
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#8c6d46]">
            Join the Community
          </p>
          <h1 className="font-editorial text-4xl text-[#141311]">
            Create Photographer Profile
          </h1>
          <p className="text-xs text-[#6f6b63]">
            Every picture has a different meaning to every person. Add your perspective.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Avatar Upload */}
          <div className="flex items-center gap-5 pb-2">
            <Avatar src={avatarUrl} name={displayName || username || "You"} size="lg" />
            <div className="space-y-1.5">
              <label className="inline-flex items-center gap-2 px-4 py-2 border border-[#cfc5b4] hover:border-[#141311] text-xs uppercase tracking-[0.12em] cursor-pointer">
                {uploadingAvatar ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5" />
                )}
                <span>{uploadingAvatar ? "Uploading..." : "Upload Portrait"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleAvatarUpload(f);
                  }}
                />
              </label>
              <p className="text-[11px] text-[#6f6b63]">Optional · JPG, PNG, or WebP</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="reg-name"
                className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-2"
              >
                Display Name *
              </label>
              <input
                id="reg-name"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Clara Lin"
                className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141311]"
              />
            </div>

            <div>
              <label
                htmlFor="reg-username"
                className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-2"
              >
                Username *
              </label>
              <input
                id="reg-username"
                type="text"
                required
                minLength={3}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="clara_sees"
                className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141311]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="reg-email"
              className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-2"
            >
              Email Address *
            </label>
            <input
              id="reg-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="clara@example.com"
              className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141311]"
            />
          </div>

          <div>
            <label
              htmlFor="reg-password"
              className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-2"
            >
              Password * (min 6 characters)
            </label>
            <input
              id="reg-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141311]"
            />
          </div>

          <div>
            <label
              htmlFor="reg-bio"
              className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-2"
            >
              Short Bio (Optional)
            </label>
            <textarea
              id="reg-bio"
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="What kinds of moments catch your eye?"
              className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141311]"
            />
          </div>

          {error && (
            <p className="text-xs text-red-800 bg-red-50 border border-red-200 p-3">{error}</p>
          )}

          <button
            type="submit"
            disabled={submitting || uploadingAvatar}
            className="w-full inline-flex items-center justify-center gap-2 bg-[#141311] text-[#faf8f4] py-3.5 text-xs uppercase tracking-[0.16em] hover:bg-[#2a2824] disabled:opacity-50 cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{submitting ? "Creating Profile..." : "Create Account"}</span>
          </button>
        </form>

        <p className="text-center text-xs text-[#6f6b63]">
          Already a member?{" "}
          <Link href="/login" className="text-[#141311] font-medium underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
