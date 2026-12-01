"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Camera,
  Edit3,
  Flag,
  Loader2,
  Lock,
  MapPin,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import type { Interpretation, Photograph, Profile } from "@/lib/types";
import { useAuth } from "@/components/providers/AuthProvider";
import { Avatar } from "@/components/ui/Avatar";
import { MasonryCard } from "@/components/gallery/MasonryCard";
import { ReportModal } from "@/components/moderation/ReportModal";

interface ProfileClientProps {
  initialProfile: Profile;
  photographs: Photograph[];
  interpretations: Interpretation[];
  saved: Photograph[];
  followers: Profile[];
  following: Profile[];
}

export function ProfileClient({
  initialProfile,
  photographs,
  interpretations,
  saved,
  followers,
  following,
}: ProfileClientProps) {
  const router = useRouter();
  const { user, refreshSession } = useAuth();
  const [profile, setProfile] = useState<Profile>(initialProfile);
  const [tab, setTab] = useState<"photos" | "interpretations" | "saved" | "network">("photos");
  const [followBusy, setFollowBusy] = useState(false);

  // Edit profile modal
  const [editOpen, setEditOpen] = useState(false);
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const [location, setLocation] = useState(profile.location);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url);
  const [isPrivate, setIsPrivate] = useState(profile.is_private);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [reportOpen, setReportOpen] = useState(false);

  const isOwner = Boolean(user && user.id === profile.id);

  const handleFollow = async () => {
    if (!user) {
      router.push(`/login?next=/profile/${profile.username}`);
      return;
    }
    setFollowBusy(true);
    try {
      const res = await fetch(`/api/profiles/${profile.username}/follow`, { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setProfile((prev) => ({
          ...prev,
          is_following: data.following,
          followers_count: data.followers_count,
        }));
      }
    } finally {
      setFollowBusy(false);
    }
  };

  const handleAvatarUpload = async (file: File) => {
    setUploadingAvatar(true);
    setEditError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("bucket", "avatars");
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) setEditError(data.error || "Upload failed.");
      else setAvatarUrl(data.url);
    } catch {
      setEditError("Could not upload avatar.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setEditError(null);
    try {
      const res = await fetch("/api/profiles/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: displayName,
          username,
          bio,
          location,
          avatar_url: avatarUrl,
          is_private: isPrivate,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditError(data.error || "Could not update profile.");
      } else if (data.profile) {
        const oldUsername = profile.username;
        setProfile(data.profile);
        setEditOpen(false);
        await refreshSession();
        if (data.profile.username !== oldUsername) {
          router.push(`/profile/${data.profile.username}`);
        } else {
          router.refresh();
        }
      }
    } catch {
      setEditError("Network error saving profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-12 sm:py-16 space-y-12">
      {/* Profile Header */}
      <section className="border-b border-[#ddd4c6] pb-10 flex flex-col md:flex-row md:items-end justify-between gap-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
          <Avatar src={profile.avatar_url} name={profile.display_name} size="xl" />
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-editorial text-4xl sm:text-5xl text-[#141311]">
                {profile.display_name}
              </h1>
              {profile.is_private && (
                <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.14em] px-2.5 py-1 border border-[#cfc5b4] bg-[#f1ebe0] text-[#6f6b63]">
                  <Lock className="w-3 h-3" /> Private
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#6f6b63]">
              <span>@{profile.username}</span>
              {profile.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {profile.location}
                </span>
              )}
            </div>
            {profile.bio && (
              <p className="text-sm sm:text-base text-[#2a2824] leading-relaxed pt-1">
                {profile.bio}
              </p>
            )}
            <div className="flex flex-wrap gap-6 pt-2 text-xs text-[#6f6b63]">
              <span>
                <strong className="text-[#141311] font-medium">{photographs.length}</strong>{" "}
                Photographs
              </span>
              <span>
                <strong className="text-[#141311] font-medium">{interpretations.length}</strong>{" "}
                Interpretations
              </span>
              <button
                type="button"
                onClick={() => setTab("network")}
                className="hover:text-[#141311] cursor-pointer"
              >
                <strong className="text-[#141311] font-medium">
                  {profile.followers_count ?? followers.length}
                </strong>{" "}
                Followers
              </button>
              <button
                type="button"
                onClick={() => setTab("network")}
                className="hover:text-[#141311] cursor-pointer"
              >
                <strong className="text-[#141311] font-medium">
                  {profile.following_count ?? following.length}
                </strong>{" "}
                Following
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {isOwner ? (
            <>
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 border border-[#141311] text-xs uppercase tracking-[0.14em] hover:bg-[#f1ebe0] cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Profile</span>
              </button>
              <Link
                href="/upload"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#141311] text-[#faf8f4] text-xs uppercase tracking-[0.14em]"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Upload</span>
              </Link>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleFollow}
                disabled={followBusy}
                className={`inline-flex items-center gap-2 px-6 py-2.5 text-xs uppercase tracking-[0.14em] border transition-colors cursor-pointer ${
                  profile.is_following
                    ? "bg-[#f1ebe0] border-[#141311] text-[#141311]"
                    : "bg-[#141311] border-[#141311] text-[#faf8f4]"
                }`}
              >
                {profile.is_following ? (
                  <>
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Following</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Follow</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                aria-label="Report profile"
                className="p-2.5 border border-[#cfc5b4] text-[#6f6b63] hover:text-[#141311] cursor-pointer"
              >
                <Flag className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </section>

      {/* Edit Profile Modal */}
      {editOpen && isOwner && (
        <div className="fixed inset-0 z-50 bg-[#141311]/55 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveProfile}
            className="bg-[#faf8f4] border border-[#ddd4c6] max-w-lg w-full p-6 sm:p-8 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-2xl text-[#141311]">Edit Profile</h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="text-[#6f6b63] hover:text-[#141311] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-4">
              <Avatar src={avatarUrl} name={displayName} size="lg" />
              <label className="inline-flex items-center gap-2 px-4 py-2 border border-[#cfc5b4] hover:border-[#141311] text-xs uppercase tracking-[0.12em] cursor-pointer">
                {uploadingAvatar ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5" />
                )}
                <span>{uploadingAvatar ? "Uploading..." : "Change Photo"}</span>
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
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-1.5">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-1.5">
                  Username
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-1.5">
                Location
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-1.5">
                Bio
              </label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-3.5 py-2.5 text-sm"
              />
            </div>

            <label className="flex items-center gap-3 text-xs text-[#2a2824] cursor-pointer">
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={(e) => setIsPrivate(e.target.checked)}
                className="accent-[#141311]"
              />
              <span>Keep profile details private from non-owners</span>
            </label>

            {editError && <p className="text-xs text-red-800">{editError}</p>}

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="px-4 py-2 text-xs uppercase tracking-[0.14em] text-[#6f6b63] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || uploadingAvatar}
                className="px-6 py-2.5 bg-[#141311] text-[#faf8f4] text-xs uppercase tracking-[0.14em] cursor-pointer"
              >
                {saving ? "Saving..." : "Save Profile"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Profile Content Tabs */}
      {profile.is_private && !isOwner ? (
        <div className="border border-[#ddd4c6] bg-[#f1ebe0]/40 p-14 text-center space-y-2">
          <Lock className="w-6 h-6 text-[#8c6d46] mx-auto" />
          <p className="font-editorial text-2xl text-[#141311]">This profile is private.</p>
          <p className="text-xs text-[#6f6b63]">
            Only public photographs shared to the community remain visible in Explore.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          <div className="flex flex-wrap gap-6 border-b border-[#ddd4c6]">
            {(
              [
                { id: "photos", label: `Photographs (${photographs.length})` },
                { id: "interpretations", label: `Interpretations (${interpretations.length})` },
                { id: "saved", label: `Saved (${saved.length})` },
                { id: "network", label: "Followers & Following" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`pb-3 text-xs uppercase tracking-[0.16em] border-b-2 transition-colors cursor-pointer ${
                  tab === item.id
                    ? "border-[#141311] text-[#141311] font-medium"
                    : "border-transparent text-[#6f6b63] hover:text-[#141311]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === "photos" &&
            (photographs.length === 0 ? (
              <p className="text-sm text-[#6f6b63] py-10 text-center">
                No photographs shared yet.
              </p>
            ) : (
              <div className="columns-1 sm:columns-2 lg:columns-3 gap-8">
                {photographs.map((p) => (
                  <MasonryCard key={p.id} photograph={p} />
                ))}
              </div>
            ))}

          {tab === "interpretations" &&
            (interpretations.length === 0 ? (
              <p className="text-sm text-[#6f6b63] py-10 text-center">
                No interpretations written yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {interpretations.map((i) => (
                  <Link
                    key={i.id}
                    href={`/photographs/${i.photograph_id}`}
                    className="border border-[#ddd4c6] bg-[#faf8f4] hover:border-[#141311] transition-colors p-5 flex gap-4 items-start"
                  >
                    {i.photograph?.image_url && (
                      <img
                        src={i.photograph.image_url}
                        alt={i.photograph.title}
                        className="w-20 h-24 object-cover border border-[#ddd4c6] shrink-0"
                      />
                    )}
                    <div className="space-y-2 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] uppercase tracking-[0.14em] bg-[#f1ebe0] text-[#8c6d46] px-2 py-0.5">
                          {i.emotion}
                        </span>
                        <span className="text-xs text-[#6f6b63] truncate">
                          on {i.photograph?.title}
                        </span>
                      </div>
                      <p className="font-editorial text-lg text-[#141311] line-clamp-3">
                        “{i.content}”
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            ))}

          {tab === "saved" &&
            (saved.length === 0 ? (
              <p className="text-sm text-[#6f6b63] py-10 text-center">
                No saved photographs yet.
              </p>
            ) : (
              <div className="columns-1 sm:columns-2 lg:columns-3 gap-8">
                {saved.map((p) => (
                  <MasonryCard key={p.id} photograph={p} />
                ))}
              </div>
            ))}

          {tab === "network" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-4">
                <h3 className="text-xs uppercase tracking-[0.16em] text-[#6f6b63]">
                  Followers ({followers.length})
                </h3>
                {followers.length === 0 ? (
                  <p className="text-xs text-[#6f6b63]">No followers yet.</p>
                ) : (
                  <div className="space-y-3">
                    {followers.map((f) => (
                      <Link
                        key={f.id}
                        href={`/profile/${f.username}`}
                        className="flex items-center gap-3 p-3 border border-[#ddd4c6] hover:border-[#141311]"
                      >
                        <Avatar src={f.avatar_url} name={f.display_name} size="sm" />
                        <div>
                          <p className="text-sm font-medium text-[#141311]">{f.display_name}</p>
                          <p className="text-xs text-[#6f6b63]">@{f.username}</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <h3 className="text-xs uppercase tracking-[0.16em] text-[#6f6b63]">
                  Following ({following.length})
                </h3>
                {following.length === 0 ? (
                  <p className="text-xs text-[#6f6b63]">Not following anyone yet.</p>
                ) : (
                  <div className="space-y-3">
                    {following.map((f) => (
                      <Link
                        key={f.id}
                        href={`/profile/${f.username}`}
                        className="flex items-center gap-3 p-3 border border-[#ddd4c6] hover:border-[#141311]"
                      >
                        <Avatar src={f.avatar_url} name={f.display_name} size="sm" />
                        <div>
                          <p className="text-sm font-medium text-[#141311]">{f.display_name}</p>
                          <p className="text-xs text-[#6f6b63]">@{f.username}</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <ReportModal
        isOpen={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="profile"
        targetId={profile.id}
        targetLabel={`@${profile.username}`}
      />
    </div>
  );
}
