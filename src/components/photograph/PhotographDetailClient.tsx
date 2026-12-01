"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  Calendar,
  Check,
  Edit3,
  Eye,
  EyeOff,
  Flag,
  Heart,
  Loader2,
  Lock,
  MapPin,
  Maximize2,
  MessageCircle,
  Plus,
  Share2,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import { EMOTION_OPTIONS, PHOTO_CATEGORIES, type PhotoCategory } from "@/lib/constants";
import type { Collection, Interpretation, Photograph, Visibility } from "@/lib/types";
import { useAuth } from "@/components/providers/AuthProvider";
import { Avatar } from "@/components/ui/Avatar";
import { ReportModal } from "@/components/moderation/ReportModal";

interface PhotographDetailClientProps {
  initialPhotograph: Photograph;
  initialInterpretations: Interpretation[];
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  try {
    return new Date(dateStr).toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

export function PhotographDetailClient({
  initialPhotograph,
  initialInterpretations,
}: PhotographDetailClientProps) {
  const router = useRouter();
  const { user, refreshNotifications } = useAuth();

  const [photo, setPhoto] = useState<Photograph>(initialPhotograph);
  const [interpretations, setInterpretations] =
    useState<Interpretation[]>(initialInterpretations);

  // Lightbox
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Social states
  const [likeBusy, setLikeBusy] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [saveMenuOpen, setSaveMenuOpen] = useState(false);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);

  // Interpretation submission
  const [emotion, setEmotion] = useState<string>(EMOTION_OPTIONS[0]);
  const [customEmotion, setCustomEmotion] = useState("");
  const [interpText, setInterpText] = useState("");
  const [interpSubmitting, setInterpSubmitting] = useState(false);
  const [interpError, setInterpError] = useState<string | null>(null);

  // Comment replies per interpretation
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replyBusy, setReplyBusy] = useState(false);

  // Owner Edit / Meaning Reveal
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState(photo.title);
  const [editDescription, setEditDescription] = useState(photo.description);
  const [editCategory, setEditCategory] = useState<PhotoCategory>(photo.category);
  const [editLocation, setEditLocation] = useState(photo.location);
  const [editPrompt, setEditPrompt] = useState(photo.capture_prompt);
  const [editMeaning, setEditMeaning] = useState(photo.personal_meaning);
  const [editVisibility, setEditVisibility] = useState<Visibility>(photo.visibility);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [revealBusy, setRevealBusy] = useState(false);

  // Moderation Report
  const [reportTarget, setReportTarget] = useState<{
    type: "photograph" | "interpretation" | "profile";
    id: string;
    label: string;
  } | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const isOwner = Boolean(user && user.id === photo.user_id);

  useEffect(() => {
    if (user && saveMenuOpen && collections.length === 0) {
      fetch("/api/collections")
        .then((r) => r.json())
        .then((d) => setCollections(d.collections ?? []))
        .catch(() => {});
    }
  }, [user, saveMenuOpen, collections.length]);

  const handleToggleLike = async () => {
    if (!user) {
      router.push(`/login?next=/photographs/${photo.id}`);
      return;
    }
    setLikeBusy(true);
    try {
      const res = await fetch(`/api/photographs/${photo.id}/like`, { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setPhoto((prev) => ({
          ...prev,
          viewer_has_liked: data.liked,
          likes_count: data.likes_count,
        }));
      }
    } finally {
      setLikeBusy(false);
    }
  };

  const handleToggleFollow = async () => {
    if (!user) {
      router.push(`/login?next=/photographs/${photo.id}`);
      return;
    }
    if (!photo.author) return;
    setFollowBusy(true);
    try {
      const res = await fetch(`/api/profiles/${photo.author.username}/follow`, {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok) {
        setPhoto((prev) => ({
          ...prev,
          author: prev.author
            ? {
                ...prev.author,
                is_following: data.following,
                followers_count: data.followers_count,
              }
            : prev.author,
        }));
      }
    } finally {
      setFollowBusy(false);
    }
  };

  const handleSaveToCollection = async (collectionId?: string) => {
    if (!user) {
      router.push(`/login?next=/photographs/${photo.id}`);
      return;
    }
    const res = await fetch(`/api/photographs/${photo.id}/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ collection_id: collectionId }),
    });
    const data = await res.json();
    if (res.ok) {
      setPhoto((prev) => {
        const currentIds = prev.viewer_saved_collection_ids ?? [];
        const cid = data.collection_id as string | undefined;
        let nextIds = currentIds;
        if (cid) {
          nextIds = currentIds.includes(cid)
            ? currentIds.filter((x) => x !== cid)
            : [...currentIds, cid];
        }
        return {
          ...prev,
          viewer_has_saved: nextIds.length > 0 || data.saved,
          viewer_saved_collection_ids: nextIds,
          saves_count: data.saves_count,
        };
      });
      showToast(data.saved ? "Saved to your collection." : "Removed from collection.");
    }
  };

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCollectionName.trim()) return;
    const res = await fetch("/api/collections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newCollectionName.trim() }),
    });
    const data = await res.json();
    if (res.ok && data.collection) {
      setCollections((prev) => [...prev, data.collection]);
      setNewCollectionName("");
      await handleSaveToCollection(data.collection.id);
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${photo.title} — BEYOND THE FRAME`,
          text: `What do you see in "${photo.title}"?`,
          url,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await navigator.clipboard.writeText(url);
    setCopiedLink(true);
    showToast("Link copied to clipboard.");
    setTimeout(() => setCopiedLink(false), 2200);
  };

  const handleInterpretationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      router.push(`/login?next=/photographs/${photo.id}`);
      return;
    }
    setInterpError(null);
    const chosenEmotion = customEmotion.trim() || emotion;
    if (interpText.trim().length < 3) {
      setInterpError("Please write a brief thought about what you see in this frame.");
      return;
    }

    setInterpSubmitting(true);
    try {
      const res = await fetch(`/api/photographs/${photo.id}/interpretations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: interpText,
          emotion: chosenEmotion,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setInterpError(data.error || "Could not publish your perspective.");
      } else if (data.interpretation) {
        setInterpretations((prev) => [data.interpretation, ...prev]);
        setPhoto((prev) => ({
          ...prev,
          interpretations_count: prev.interpretations_count + 1,
          viewer_has_interpreted: true,
        }));
        setInterpText("");
        setCustomEmotion("");
        showToast("Your perspective has been added.");
        void refreshNotifications();
      }
    } catch {
      setInterpError("Network error while submitting your perspective.");
    } finally {
      setInterpSubmitting(false);
    }
  };

  const handleDeleteInterpretation = async (interpId: string) => {
    const res = await fetch(`/api/interpretations/${interpId}`, { method: "DELETE" });
    if (res.ok) {
      setInterpretations((prev) => prev.filter((i) => i.id !== interpId));
      setPhoto((prev) => ({
        ...prev,
        interpretations_count: Math.max(0, prev.interpretations_count - 1),
      }));
      showToast("Interpretation removed.");
    }
  };

  const handlePostReply = async (e: React.FormEvent, interpretationId: string) => {
    e.preventDefault();
    if (!user) {
      router.push(`/login?next=/photographs/${photo.id}`);
      return;
    }
    if (!replyText.trim()) return;
    setReplyBusy(true);
    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          photograph_id: photo.id,
          interpretation_id: interpretationId,
          content: replyText.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.comment) {
        setInterpretations((prev) =>
          prev.map((item) =>
            item.id === interpretationId
              ? { ...item, comments: [...(item.comments ?? []), data.comment] }
              : item
          )
        );
        setReplyText("");
        setReplyOpenId(null);
      }
    } finally {
      setReplyBusy(false);
    }
  };

  const handleToggleRevealMeaning = async () => {
    if (!isOwner) return;
    setRevealBusy(true);
    try {
      const res = await fetch(`/api/photographs/${photo.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meaning_revealed: !photo.meaning_revealed,
          personal_meaning: editMeaning || photo.personal_meaning,
        }),
      });
      const data = await res.json();
      if (res.ok && data.photograph) {
        setPhoto(data.photograph);
        showToast(
          data.photograph.meaning_revealed
            ? "Your meaning is now revealed to the community."
            : "Your meaning is tucked back behind the veil."
        );
      }
    } finally {
      setRevealBusy(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditBusy(true);
    setEditError(null);
    try {
      const res = await fetch(`/api/photographs/${photo.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          description: editDescription,
          category: editCategory,
          location: editLocation,
          capture_prompt: editPrompt,
          personal_meaning: editMeaning,
          visibility: editVisibility,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditError(data.error || "Could not save changes.");
      } else if (data.photograph) {
        setPhoto(data.photograph);
        setEditOpen(false);
        showToast("Photograph updated.");
      }
    } catch {
      setEditError("Network error updating photograph.");
    } finally {
      setEditBusy(false);
    }
  };

  const handleDeletePhoto = async () => {
    const res = await fetch(`/api/photographs/${photo.id}`, { method: "DELETE" });
    if (res.ok) {
      router.push("/explore");
      router.refresh();
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14">
      {/* Floating Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#141311] text-[#faf8f4] px-5 py-3 text-xs tracking-wide shadow-xl border border-[#2a2824]">
          {toast}
        </div>
      )}

      {/* Breadcrumb */}
      <div className="mb-8 flex items-center justify-between text-xs text-[#6f6b63]">
        <div className="flex items-center gap-2">
          <Link href="/explore" className="hover:text-[#141311] transition-colors">
            Explore
          </Link>
          <span>/</span>
          <Link
            href={`/explore?category=${encodeURIComponent(photo.category)}`}
            className="hover:text-[#141311] transition-colors"
          >
            {photo.category}
          </Link>
          <span>/</span>
          <span className="text-[#141311] truncate max-w-[200px] sm:max-w-xs">{photo.title}</span>
        </div>

        {isOwner && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditOpen((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#cfc5b4] hover:border-[#141311] text-[#141311] text-[11px] uppercase tracking-[0.14em] cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => setDeleteConfirm(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-red-300 text-red-800 hover:bg-red-50 text-[11px] uppercase tracking-[0.14em] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>
        )}
      </div>

      {/* Delete Confirmation */}
      {deleteConfirm && (
        <div className="mb-8 border border-red-300 bg-red-50/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm text-red-950">
            Permanently delete <strong>{photo.title}</strong> and all its interpretations? This
            cannot be undone.
          </p>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setDeleteConfirm(false)}
              className="px-4 py-2 text-xs uppercase tracking-[0.12em] border border-[#cfc5b4] bg-[#faf8f4] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDeletePhoto}
              className="px-4 py-2 text-xs uppercase tracking-[0.12em] bg-red-800 text-white cursor-pointer"
            >
              Confirm Delete
            </button>
          </div>
        </div>
      )}

      {/* Owner Edit Drawer */}
      {editOpen && isOwner && (
        <form
          onSubmit={handleSaveEdit}
          className="mb-10 border border-[#cfc5b4] bg-[#f1ebe0]/60 p-6 sm:p-8 space-y-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-2xl text-[#141311]">Edit Photograph Details</h2>
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="text-[#6f6b63] hover:text-[#141311] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-1.5">
                Title
              </label>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-1.5">
                Category
              </label>
              <select
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value as PhotoCategory)}
                className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-3.5 py-2.5 text-sm"
              >
                {PHOTO_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-1.5">
                Location
              </label>
              <input
                type="text"
                value={editLocation}
                onChange={(e) => setEditLocation(e.target.value)}
                className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-1.5">
                Visibility
              </label>
              <select
                value={editVisibility}
                onChange={(e) => setEditVisibility(e.target.value as Visibility)}
                className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-3.5 py-2.5 text-sm"
              >
                <option value="public">Public</option>
                <option value="followers">Followers Only</option>
                <option value="private">Private</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-1.5">
              Description
            </label>
            <input
              type="text"
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-1.5">
              What made you capture this photograph?
            </label>
            <textarea
              rows={2}
              required
              value={editPrompt}
              onChange={(e) => setEditPrompt(e.target.value)}
              className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-1.5">
              Personal Meaning
            </label>
            <textarea
              rows={2}
              value={editMeaning}
              onChange={(e) => setEditMeaning(e.target.value)}
              className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-3.5 py-2.5 text-sm"
            />
          </div>

          {editError && <p className="text-xs text-red-800">{editError}</p>}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="px-4 py-2 text-xs uppercase tracking-[0.14em] text-[#6f6b63] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editBusy}
              className="px-6 py-2.5 bg-[#141311] text-[#faf8f4] text-xs uppercase tracking-[0.14em] cursor-pointer"
            >
              {editBusy ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      )}

      {/* Main Split: Exhibition Frame + Story Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Large Photograph */}
        <div className="lg:col-span-7">
          <div className="relative group bg-[#141311]/5 border border-[#ddd4c6] overflow-hidden">
            <img
              src={photo.image_url}
              alt={photo.title}
              className="w-full h-auto max-h-[78vh] object-contain mx-auto block"
            />
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label="Inspect full size"
              className="absolute bottom-4 right-4 bg-[#141311]/80 text-[#faf8f4] p-2.5 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>

          {/* Action Bar below frame */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-b border-[#ddd4c6] pb-5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleToggleLike}
                disabled={likeBusy}
                className={`inline-flex items-center gap-2 px-4 py-2 border text-xs uppercase tracking-[0.14em] transition-colors cursor-pointer ${
                  photo.viewer_has_liked
                    ? "bg-[#141311] text-[#faf8f4] border-[#141311]"
                    : "bg-[#faf8f4] text-[#141311] border-[#cfc5b4] hover:border-[#141311]"
                }`}
              >
                <Heart
                  className={`w-3.5 h-3.5 ${photo.viewer_has_liked ? "fill-current" : ""}`}
                />
                <span>{photo.likes_count}</span>
              </button>

              {/* Save to Collection Popover */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      router.push(`/login?next=/photographs/${photo.id}`);
                      return;
                    }
                    setSaveMenuOpen((prev) => !prev);
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2 border text-xs uppercase tracking-[0.14em] transition-colors cursor-pointer ${
                    photo.viewer_has_saved
                      ? "bg-[#f1ebe0] text-[#141311] border-[#8c6d46]"
                      : "bg-[#faf8f4] text-[#141311] border-[#cfc5b4] hover:border-[#141311]"
                  }`}
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 ${photo.viewer_has_saved ? "fill-current" : ""}`}
                  />
                  <span>{photo.viewer_has_saved ? "Saved" : "Save"}</span>
                </button>

                {saveMenuOpen && user && (
                  <div className="absolute left-0 mt-2 w-72 bg-[#faf8f4] border border-[#ddd4c6] shadow-xl p-4 z-30 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] uppercase tracking-[0.16em] text-[#6f6b63]">
                        Save to Collection
                      </span>
                      <button
                        type="button"
                        onClick={() => setSaveMenuOpen(false)}
                        className="text-[#6f6b63] hover:text-[#141311] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {collections.map((col) => {
                        const isSavedHere = (photo.viewer_saved_collection_ids ?? []).includes(
                          col.id
                        );
                        return (
                          <button
                            key={col.id}
                            type="button"
                            onClick={() => handleSaveToCollection(col.id)}
                            className="w-full flex items-center justify-between px-3 py-2 text-xs border border-[#ede6da] hover:bg-[#f1ebe0]/60 cursor-pointer"
                          >
                            <span className="truncate">{col.name}</span>
                            {isSavedHere && <Check className="w-3.5 h-3.5 text-[#8c6d46]" />}
                          </button>
                        );
                      })}
                    </div>
                    <form onSubmit={handleCreateCollection} className="flex gap-2 pt-2 border-t border-[#ede6da]">
                      <input
                        type="text"
                        value={newCollectionName}
                        onChange={(e) => setNewCollectionName(e.target.value)}
                        placeholder="New collection..."
                        className="flex-1 bg-[#faf8f4] border border-[#cfc5b4] px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="submit"
                        aria-label="Create collection"
                        className="px-2.5 py-1.5 bg-[#141311] text-[#faf8f4] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-2 px-4 py-2 border border-[#cfc5b4] hover:border-[#141311] text-xs uppercase tracking-[0.14em] cursor-pointer"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                <span>{copiedLink ? "Copied" : "Share"}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                setReportTarget({
                  type: "photograph",
                  id: photo.id,
                  label: `"${photo.title}"`,
                })
              }
              className="inline-flex items-center gap-1.5 text-xs text-[#6f6b63] hover:text-[#141311] cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Report</span>
            </button>
          </div>
        </div>

        {/* Right: Story, Metadata, & Photographer's Meaning */}
        <div className="lg:col-span-5 space-y-8">
          {/* Category + Visibility */}
          <div className="flex items-center justify-between gap-3">
            <Link
              href={`/explore?category=${encodeURIComponent(photo.category)}`}
              className="text-[11px] uppercase tracking-[0.18em] text-[#8c6d46] border border-[#ddd4c6] bg-[#f1ebe0]/60 px-3 py-1"
            >
              {photo.category}
            </Link>
            {photo.visibility !== "public" && (
              <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-[#6f6b63]">
                <Lock className="w-3 h-3" />
                {photo.visibility}
              </span>
            )}
          </div>

          {/* Title & Description */}
          <div className="space-y-3">
            <h1 className="font-editorial text-4xl sm:text-5xl text-[#141311] leading-tight">
              {photo.title}
            </h1>
            {photo.description && (
              <p className="text-base text-[#2a2824] leading-relaxed">{photo.description}</p>
            )}
          </div>

          {/* Photographer Attribution */}
          {photo.author && (
            <div className="flex items-center justify-between gap-4 py-4 border-y border-[#ddd4c6]">
              <Link
                href={`/profile/${photo.author.username}`}
                className="flex items-center gap-3 min-w-0 group"
              >
                <Avatar
                  src={photo.author.avatar_url}
                  name={photo.author.display_name}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#141311] group-hover:text-[#8c6d46] truncate">
                    {photo.author.display_name}
                  </p>
                  <p className="text-xs text-[#6f6b63]">@{photo.author.username}</p>
                </div>
              </Link>

              {!isOwner && (
                <button
                  type="button"
                  onClick={handleToggleFollow}
                  disabled={followBusy}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs uppercase tracking-[0.14em] border transition-colors cursor-pointer shrink-0 ${
                    photo.author.is_following
                      ? "bg-[#f1ebe0] border-[#141311] text-[#141311]"
                      : "bg-[#141311] border-[#141311] text-[#faf8f4] hover:bg-[#2a2824]"
                  }`}
                >
                  {photo.author.is_following ? (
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
              )}
            </div>
          )}

          {/* Metadata Dates & Place */}
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-[#6f6b63]">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              Uploaded {formatDate(photo.created_at)}
            </span>
            {photo.date_captured && (
              <span>Captured {formatDate(photo.date_captured)}</span>
            )}
            {photo.location && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" />
                {photo.location}
              </span>
            )}
          </div>

          {/* Original Story Behind the Capture */}
          <div className="space-y-2">
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#6f6b63]">
              Why I Pressed the Shutter
            </p>
            <p className="font-editorial text-xl text-[#141311] leading-relaxed">
              “{photo.capture_prompt}”
            </p>
          </div>

          {/* Photographer's Meaning Reveal Section */}
          <div className="border border-[#ddd4c6] bg-[#f1ebe0]/55 p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#8c6d46]" />
                <span className="text-[11px] uppercase tracking-[0.18em] text-[#8c6d46] font-medium">
                  Photographer’s Personal Meaning
                </span>
              </div>
              {photo.meaning_revealed ? (
                <span className="text-[10px] uppercase tracking-[0.14em] text-[#141311] bg-[#faf8f4] border border-[#ddd4c6] px-2.5 py-0.5">
                  Revealed
                </span>
              ) : (
                <span className="text-[10px] uppercase tracking-[0.14em] text-[#6f6b63] bg-[#faf8f4] border border-[#ddd4c6] px-2.5 py-0.5">
                  Veiled
                </span>
              )}
            </div>

            {photo.meaning_revealed ? (
              <div className="space-y-3">
                <p className="font-editorial italic text-xl text-[#141311] leading-relaxed border-l-2 border-[#8c6d46] pl-4">
                  {photo.personal_meaning ||
                    "The photographer chose to let the frame speak without a fixed meaning."}
                </p>
                {isOwner && (
                  <button
                    type="button"
                    onClick={handleToggleRevealMeaning}
                    disabled={revealBusy}
                    className="inline-flex items-center gap-1.5 text-xs text-[#6f6b63] hover:text-[#141311] underline cursor-pointer"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Hide meaning again</span>
                  </button>
                )}
              </div>
            ) : isOwner ? (
              <div className="space-y-3">
                <p className="text-xs text-[#6f6b63] leading-relaxed">
                  {photo.personal_meaning
                    ? `Your private note: "${photo.personal_meaning}"`
                    : "You haven't added a personal meaning yet—you can add one in Edit before revealing."}
                </p>
                <button
                  type="button"
                  onClick={handleToggleRevealMeaning}
                  disabled={revealBusy}
                  className="inline-flex items-center gap-2 bg-[#141311] text-[#faf8f4] px-5 py-2.5 text-xs uppercase tracking-[0.14em] hover:bg-[#2a2824] cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>
                    {revealBusy ? "Revealing..." : "Reveal My Meaning to the Community"}
                  </span>
                </button>
              </div>
            ) : (
              <p className="text-sm text-[#6f6b63] leading-relaxed">
                The photographer has kept their own meaning veiled for now so you can read the
                photograph with fresh eyes. Share your interpretation below—you’ll be notified when
                they reveal theirs.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* THE HEART OF THE PLATFORM: "What Do You See In This Picture?" */}
      <section className="mt-16 sm:mt-24 pt-14 border-t border-[#ddd4c6]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          {/* Left Column: Prompt + Form */}
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-3">
              <p className="text-[11px] uppercase tracking-[0.22em] text-[#8c6d46]">
                Open Dialogue · {interpretations.length}{" "}
                {interpretations.length === 1 ? "Perspective" : "Perspectives"}
              </p>
              <h2 className="font-editorial text-3xl sm:text-4xl text-[#141311]">
                What Do You See In This Picture?
              </h2>
              <p className="text-sm text-[#6f6b63] leading-relaxed">
                There is no right answer. Tell the photographer and fellow viewers what story,
                emotion, or memory awakens when you look at this frame.
              </p>
            </div>

            {user ? (
              <form
                onSubmit={handleInterpretationSubmit}
                className="border border-[#ddd4c6] bg-[#faf8f4] p-6 space-y-5 shadow-xs"
              >
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.16em] text-[#6f6b63] mb-2.5">
                    Emotion or Feeling It Evokes
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {EMOTION_OPTIONS.map((em) => {
                      const active = emotion === em && !customEmotion;
                      return (
                        <button
                          key={em}
                          type="button"
                          onClick={() => {
                            setEmotion(em);
                            setCustomEmotion("");
                          }}
                          className={`px-3 py-1.5 text-xs border transition-colors cursor-pointer ${
                            active
                              ? "bg-[#141311] text-[#faf8f4] border-[#141311]"
                              : "bg-[#faf8f4] text-[#6f6b63] border-[#ddd4c6] hover:border-[#141311]"
                          }`}
                        >
                          {em}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="text"
                    value={customEmotion}
                    onChange={(e) => setCustomEmotion(e.target.value)}
                    placeholder="Or name your own feeling (e.g., Quiet Ache)..."
                    className="mt-2.5 w-full bg-[#faf8f4] border border-[#cfc5b4] px-3 py-2 text-xs text-[#141311] focus:outline-none focus:border-[#141311]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="interp-content"
                    className="block text-[11px] uppercase tracking-[0.16em] text-[#6f6b63] mb-2"
                  >
                    Your Personal Interpretation
                  </label>
                  <textarea
                    id="interp-content"
                    rows={4}
                    value={interpText}
                    onChange={(e) => setInterpText(e.target.value)}
                    placeholder="What happens just before or after this moment? Who is in the frame, or what does the light remind you of?"
                    className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-4 py-3 text-sm text-[#141311] focus:outline-none focus:border-[#141311]"
                  />
                </div>

                {interpError && (
                  <p className="text-xs text-red-800 bg-red-50 border border-red-200 p-3">
                    {interpError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={interpSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 bg-[#141311] text-[#faf8f4] py-3.5 text-xs uppercase tracking-[0.16em] hover:bg-[#2a2824] disabled:opacity-50 cursor-pointer"
                >
                  {interpSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {interpSubmitting ? "Sharing Perspective..." : "Submit Your Perspective"}
                  </span>
                </button>
              </form>
            ) : (
              <div className="border border-[#ddd4c6] bg-[#f1ebe0]/50 p-6 space-y-4">
                <p className="font-editorial text-xl text-[#141311]">
                  Add your eyes to the conversation
                </p>
                <p className="text-xs text-[#6f6b63] leading-relaxed">
                  Sign in to leave your personal interpretation, tag the emotion it evokes, and
                  receive a note if the photographer reveals their meaning.
                </p>
                <div className="flex gap-3">
                  <Link
                    href={`/login?next=/photographs/${photo.id}`}
                    className="px-5 py-2.5 bg-[#141311] text-[#faf8f4] text-xs uppercase tracking-[0.14em]"
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/register"
                    className="px-5 py-2.5 border border-[#141311] text-[#141311] text-xs uppercase tracking-[0.14em]"
                  >
                    Join Free
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Interpretations Thread */}
          <div className="lg:col-span-7 space-y-6">
            {interpretations.length === 0 ? (
              <div className="border border-[#ddd4c6] bg-[#f1ebe0]/30 p-12 text-center space-y-3">
                <p className="font-editorial text-2xl text-[#141311]">
                  No perspectives shared yet.
                </p>
                <p className="text-sm text-[#6f6b63]">
                  Be the first person to tell @{photo.author?.username ?? "the photographer"} what
                  this frame awakens in you.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#ddd4c6] border-t border-b border-[#ddd4c6]">
                {interpretations.map((interp) => {
                  const isInterpOwner = Boolean(user && user.id === interp.user_id);
                  return (
                    <article key={interp.id} className="py-7 space-y-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3">
                          {interp.author && (
                            <Link href={`/profile/${interp.author.username}`}>
                              <Avatar
                                src={interp.author.avatar_url}
                                name={interp.author.display_name}
                                size="sm"
                              />
                            </Link>
                          )}
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={`/profile/${interp.author?.username ?? ""}`}
                                className="text-sm font-medium text-[#141311] hover:text-[#8c6d46]"
                              >
                                {interp.author?.display_name ?? "Viewer"}
                              </Link>
                              <span className="text-xs text-[#6f6b63]">
                                @{interp.author?.username}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#6f6b63]">
                              {formatDate(interp.created_at)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[11px] uppercase tracking-[0.14em] bg-[#f1ebe0] text-[#8c6d46] border border-[#ddd4c6] px-3 py-1">
                            {interp.emotion}
                          </span>
                          {isInterpOwner ? (
                            <button
                              type="button"
                              onClick={() => handleDeleteInterpretation(interp.id)}
                              title="Delete your interpretation"
                              className="p-1.5 text-[#6f6b63] hover:text-red-800 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setReportTarget({
                                  type: "interpretation",
                                  id: interp.id,
                                  label: `interpretation by @${interp.author?.username ?? "user"}`,
                                })
                              }
                              title="Report interpretation"
                              className="p-1.5 text-[#6f6b63] hover:text-[#141311] cursor-pointer"
                            >
                              <Flag className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="font-editorial text-xl sm:text-[1.35rem] text-[#141311] leading-relaxed pl-0 sm:pl-11">
                        {interp.content}
                      </p>

                      {/* Replies & Reply Action */}
                      <div className="pl-0 sm:pl-11 space-y-3">
                        {(interp.comments ?? []).length > 0 && (
                          <div className="space-y-2.5 border-l border-[#ddd4c6] pl-4 pt-1">
                            {(interp.comments ?? []).map((c) => (
                              <div key={c.id} className="text-xs space-y-1">
                                <div className="flex items-center gap-2">
                                  <Link
                                    href={`/profile/${c.author?.username ?? ""}`}
                                    className="font-medium text-[#141311] hover:underline"
                                  >
                                    @{c.author?.username}
                                  </Link>
                                  <span className="text-[#8c867c]">
                                    {formatDate(c.created_at)}
                                  </span>
                                </div>
                                <p className="text-[#2a2824] leading-relaxed">{c.content}</p>
                              </div>
                            ))}
                          </div>
                        )}

                        {replyOpenId === interp.id ? (
                          <form
                            onSubmit={(e) => handlePostReply(e, interp.id)}
                            className="flex gap-2 pt-1"
                          >
                            <input
                              type="text"
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              placeholder="Respond to this perspective..."
                              className="flex-1 bg-[#faf8f4] border border-[#cfc5b4] px-3 py-2 text-xs focus:outline-none focus:border-[#141311]"
                            />
                            <button
                              type="submit"
                              disabled={replyBusy}
                              className="px-4 py-2 bg-[#141311] text-[#faf8f4] text-[11px] uppercase tracking-[0.14em] cursor-pointer"
                            >
                              Reply
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setReplyOpenId(null);
                                setReplyText("");
                              }}
                              className="px-2 text-xs text-[#6f6b63] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (!user) {
                                router.push(`/login?next=/photographs/${photo.id}`);
                                return;
                              }
                              setReplyOpenId(interp.id);
                            }}
                            className="inline-flex items-center gap-1.5 text-xs text-[#6f6b63] hover:text-[#141311] cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>Reply to perspective</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Fullscreen Lightbox */}
      {lightboxOpen && (
        <div
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 bg-[#141311]/95 flex items-center justify-center p-4 sm:p-10 cursor-zoom-out"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close fullscreen view"
            className="absolute top-6 right-6 text-[#faf8f4] hover:text-[#cfc5b4] cursor-pointer"
          >
            <X className="w-7 h-7" />
          </button>
          <img
            src={photo.image_url}
            alt={photo.title}
            className="max-w-full max-h-full object-contain"
          />
        </div>
      )}

      {/* Moderation Report Modal */}
      {reportTarget && (
        <ReportModal
          isOpen={true}
          onClose={() => setReportTarget(null)}
          targetType={reportTarget.type}
          targetId={reportTarget.id}
          targetLabel={reportTarget.label}
        />
      )}
    </div>
  );
}
