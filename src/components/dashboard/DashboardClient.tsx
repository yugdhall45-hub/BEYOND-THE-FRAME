"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Bookmark,
  Camera,
  CheckCheck,
  Eye,
  FolderPlus,
  MessageCircle,
  Trash2,
  Users,
} from "lucide-react";
import type {
  Collection,
  Interpretation,
  NotificationItem,
  Photograph,
  Profile,
} from "@/lib/types";
import { Avatar } from "@/components/ui/Avatar";
import { MasonryCard } from "@/components/gallery/MasonryCard";
import { useAuth } from "@/components/providers/AuthProvider";

interface DashboardClientProps {
  profile: Profile;
  initialPhotos: Photograph[];
  initialInterpretations: Interpretation[];
  initialSaved: Photograph[];
  initialCollections: Collection[];
  followers: Profile[];
  following: Profile[];
  initialNotifications: NotificationItem[];
  defaultTab?: string;
}

export function DashboardClient({
  profile,
  initialPhotos,
  initialInterpretations,
  initialSaved,
  initialCollections,
  followers,
  following,
  initialNotifications,
  defaultTab,
}: DashboardClientProps) {
  const router = useRouter();
  const { markAllNotificationsRead } = useAuth();

  const initialActive =
    defaultTab === "notifications" ||
    defaultTab === "interpretations" ||
    defaultTab === "saved" ||
    defaultTab === "network"
      ? defaultTab
      : "uploads";

  const [tab, setTab] = useState<"uploads" | "interpretations" | "saved" | "network" | "notifications">(
    initialActive
  );
  const [photos, setPhotos] = useState(initialPhotos);
  const [collections, setCollections] = useState(initialCollections);
  const [notifications, setNotifications] = useState(initialNotifications);
  const [newColName, setNewColName] = useState("");

  const handleDeletePhoto = async (photoId: string) => {
    const res = await fetch(`/api/photographs/${photoId}`, { method: "DELETE" });
    if (res.ok) {
      setPhotos((prev) => prev.filter((p) => p.id !== photoId));
      router.refresh();
    }
  };

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim()) return;
    const res = await fetch("/api/collections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newColName.trim() }),
    });
    const data = await res.json();
    if (res.ok && data.collection) {
      setCollections((prev) => [...prev, data.collection]);
      setNewColName("");
    }
  };

  const handleMarkAllRead = async () => {
    await markAllNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-12 sm:py-16 space-y-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-[#ddd4c6] pb-8">
        <div className="flex items-center gap-4">
          <Avatar src={profile.avatar_url} name={profile.display_name} size="lg" />
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#8c6d46]">
              Personal Studio
            </p>
            <h1 className="font-editorial text-3xl sm:text-4xl text-[#141311]">
              {profile.display_name}
            </h1>
            <Link
              href={`/profile/${profile.username}`}
              className="text-xs text-[#6f6b63] hover:text-[#141311] underline"
            >
              View public profile (@{profile.username})
            </Link>
          </div>
        </div>

        <Link
          href="/upload"
          className="inline-flex items-center gap-2.5 bg-[#141311] text-[#faf8f4] px-6 py-3 text-xs uppercase tracking-[0.16em] hover:bg-[#2a2824] self-start md:self-auto"
        >
          <Camera className="w-4 h-4" />
          <span>Share New Moment</span>
        </Link>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="border border-[#ddd4c6] bg-[#faf8f4] p-5">
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#6f6b63]">Uploaded</p>
          <p className="font-editorial text-3xl text-[#141311] mt-1">{photos.length}</p>
        </div>
        <div className="border border-[#ddd4c6] bg-[#faf8f4] p-5">
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#6f6b63]">Interpretations</p>
          <p className="font-editorial text-3xl text-[#141311] mt-1">
            {initialInterpretations.length}
          </p>
        </div>
        <div className="border border-[#ddd4c6] bg-[#faf8f4] p-5">
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#6f6b63]">Saved Frames</p>
          <p className="font-editorial text-3xl text-[#141311] mt-1">{initialSaved.length}</p>
        </div>
        <div className="border border-[#ddd4c6] bg-[#faf8f4] p-5">
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#6f6b63]">Followers</p>
          <p className="font-editorial text-3xl text-[#141311] mt-1">{followers.length}</p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-6 border-b border-[#ddd4c6]">
        {(
          [
            { id: "uploads", label: "My Photographs", icon: Camera },
            { id: "interpretations", label: "My Interpretations", icon: MessageCircle },
            { id: "saved", label: "Saved & Collections", icon: Bookmark },
            { id: "network", label: "Followers & Following", icon: Users },
            {
              id: "notifications",
              label: `Notifications${unreadCount ? ` (${unreadCount})` : ""}`,
              icon: Bell,
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 pb-3 text-xs uppercase tracking-[0.14em] border-b-2 transition-colors cursor-pointer ${
                active
                  ? "border-[#141311] text-[#141311] font-medium"
                  : "border-transparent text-[#6f6b63] hover:text-[#141311]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {tab === "uploads" &&
        (photos.length === 0 ? (
          <div className="border border-[#ddd4c6] bg-[#f1ebe0]/40 p-12 text-center space-y-4">
            <p className="font-editorial text-2xl text-[#141311]">
              You haven’t shared any photographs yet.
            </p>
            <Link
              href="/upload"
              className="inline-block px-6 py-3 bg-[#141311] text-[#faf8f4] text-xs uppercase tracking-[0.14em]"
            >
              Share Your First Moment
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {photos.map((p) => (
              <div key={p.id} className="border border-[#ddd4c6] bg-[#faf8f4] flex flex-col">
                <Link href={`/photographs/${p.id}`} className="block aspect-[4/3] overflow-hidden bg-[#e5dccd]">
                  <img
                    src={p.image_url}
                    alt={p.title}
                    className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-500"
                  />
                </Link>
                <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.14em] text-[#6f6b63]">
                      <span>{p.category}</span>
                      <span>{p.interpretations_count} perspectives</span>
                    </div>
                    <Link
                      href={`/photographs/${p.id}`}
                      className="font-editorial text-xl text-[#141311] hover:text-[#8c6d46] block mt-1"
                    >
                      {p.title}
                    </Link>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-[#ede6da]">
                    <Link
                      href={`/photographs/${p.id}`}
                      className="inline-flex items-center gap-1.5 text-xs text-[#2a2824] hover:text-[#141311]"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Open / Edit</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDeletePhoto(p.id)}
                      className="inline-flex items-center gap-1 text-xs text-[#6f6b63] hover:text-red-800 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ))}

      {tab === "interpretations" &&
        (initialInterpretations.length === 0 ? (
          <div className="border border-[#ddd4c6] bg-[#f1ebe0]/40 p-12 text-center space-y-3">
            <p className="font-editorial text-2xl text-[#141311]">
              You haven’t interpreted any photographs yet.
            </p>
            <Link
              href="/explore"
              className="inline-block px-6 py-3 bg-[#141311] text-[#faf8f4] text-xs uppercase tracking-[0.14em]"
            >
              Explore Photographs
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {initialInterpretations.map((i) => (
              <Link
                key={i.id}
                href={`/photographs/${i.photograph_id}`}
                className="border border-[#ddd4c6] bg-[#faf8f4] hover:border-[#141311] p-5 flex gap-4"
              >
                {i.photograph?.image_url && (
                  <img
                    src={i.photograph.image_url}
                    alt={i.photograph.title}
                    className="w-20 h-24 object-cover border border-[#ddd4c6] shrink-0"
                  />
                )}
                <div className="space-y-1.5 min-w-0">
                  <span className="inline-block text-[10px] uppercase tracking-[0.14em] bg-[#f1ebe0] text-[#8c6d46] px-2 py-0.5">
                    {i.emotion}
                  </span>
                  <p className="font-editorial text-lg text-[#141311] line-clamp-2">
                    “{i.content}”
                  </p>
                  <p className="text-xs text-[#6f6b63] truncate">
                    On {i.photograph?.title}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        ))}

      {tab === "saved" && (
        <div className="space-y-8">
          <div className="border border-[#ddd4c6] bg-[#f1ebe0]/40 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-editorial text-2xl text-[#141311]">Your Collections</h2>
              <div className="flex flex-wrap gap-2 mt-2">
                {collections.map((c) => (
                  <span
                    key={c.id}
                    className="text-xs px-3 py-1 bg-[#faf8f4] border border-[#cfc5b4]"
                  >
                    {c.name} ({c.items_count ?? 0})
                  </span>
                ))}
              </div>
            </div>
            <form onSubmit={handleCreateCollection} className="flex gap-2">
              <input
                type="text"
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="New collection title..."
                className="bg-[#faf8f4] border border-[#cfc5b4] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#141311] text-[#faf8f4] text-xs uppercase tracking-[0.12em] cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Create</span>
              </button>
            </form>
          </div>

          {initialSaved.length === 0 ? (
            <p className="text-sm text-[#6f6b63] text-center py-8">
              Save photographs while exploring to keep them here.
            </p>
          ) : (
            <div className="columns-1 sm:columns-2 lg:columns-3 gap-8">
              {initialSaved.map((p) => (
                <MasonryCard key={p.id} photograph={p} />
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "network" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-4">
            <h2 className="text-xs uppercase tracking-[0.16em] text-[#6f6b63]">
              Followers ({followers.length})
            </h2>
            {followers.length === 0 ? (
              <p className="text-xs text-[#6f6b63]">No followers yet.</p>
            ) : (
              <div className="space-y-3">
                {followers.map((f) => (
                  <Link
                    key={f.id}
                    href={`/profile/${f.username}`}
                    className="flex items-center gap-3 p-3.5 border border-[#ddd4c6] hover:border-[#141311]"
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
            <h2 className="text-xs uppercase tracking-[0.16em] text-[#6f6b63]">
              Following ({following.length})
            </h2>
            {following.length === 0 ? (
              <p className="text-xs text-[#6f6b63]">You aren’t following anyone yet.</p>
            ) : (
              <div className="space-y-3">
                {following.map((f) => (
                  <Link
                    key={f.id}
                    href={`/profile/${f.username}`}
                    className="flex items-center gap-3 p-3.5 border border-[#ddd4c6] hover:border-[#141311]"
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

      {tab === "notifications" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs uppercase tracking-[0.16em] text-[#6f6b63]">
              Recent Activity
            </h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1.5 text-xs text-[#8c6d46] hover:text-[#141311] underline cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all as read</span>
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <p className="text-sm text-[#6f6b63] py-10 text-center">
              No notifications yet.
            </p>
          ) : (
            <div className="divide-y divide-[#ddd4c6] border border-[#ddd4c6]">
              {notifications.map((n) => (
                <Link
                  key={n.id}
                  href={n.photograph_id ? `/photographs/${n.photograph_id}` : "/dashboard"}
                  className={`flex items-center justify-between gap-4 p-4 hover:bg-[#f1ebe0]/45 transition-colors ${
                    !n.is_read ? "bg-[#f1ebe0]/35" : ""
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      src={n.actor?.avatar_url}
                      name={n.actor?.display_name ?? "Member"}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-sm text-[#141311]">{n.message}</p>
                      <p className="text-xs text-[#6f6b63]">
                        {new Date(n.created_at).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  {n.photograph?.image_url && (
                    <img
                      src={n.photograph.image_url}
                      alt={n.photograph.title}
                      className="w-12 h-12 object-cover border border-[#ddd4c6] shrink-0"
                    />
                  )}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
