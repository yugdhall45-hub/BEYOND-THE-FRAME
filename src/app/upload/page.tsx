"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Lock, UploadCloud, Globe, Users } from "lucide-react";
import { PHOTO_CATEGORIES, type PhotoCategory } from "@/lib/constants";
import { useAuth } from "@/components/providers/AuthProvider";
import type { Visibility } from "@/lib/types";

export default function UploadPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [imageUrl, setImageUrl] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [aspectRatio, setAspectRatio] = useState("4/5");
  const [uploadingImage, setUploadingImage] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<PhotoCategory>("Everyday Moments");
  const [location, setLocation] = useState("");
  const [dateCaptured, setDateCaptured] = useState("");
  const [capturePrompt, setCapturePrompt] = useState("");
  const [personalMeaning, setPersonalMeaning] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("public");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileSelected = async (file: File) => {
    setError(null);
    setUploadingImage(true);
    try {
      // Detect natural aspect ratio locally
      const localObjUrl = URL.createObjectURL(file);
      setPreviewUrl(localObjUrl);
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth && img.naturalHeight) {
          const r = img.naturalWidth / img.naturalHeight;
          if (r > 1.3) setAspectRatio("3/2");
          else if (r > 1.08) setAspectRatio("4/3");
          else if (r > 0.92) setAspectRatio("1/1");
          else setAspectRatio("4/5");
        }
      };
      img.src = localObjUrl;

      const formData = new FormData();
      formData.append("file", file);
      formData.append("bucket", "photographs");

      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Image upload failed.");
        setPreviewUrl("");
        setImageUrl("");
      } else {
        setImageUrl(data.url);
      }
    } catch {
      setError("Could not upload image. Please check the file and try again.");
      setPreviewUrl("");
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!imageUrl) {
      setError("Please upload a photograph first.");
      return;
    }
    if (!title.trim()) {
      setError("Please give your photograph a title.");
      return;
    }
    if (!capturePrompt.trim()) {
      setError("Please tell the community what made you capture this photograph.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/photographs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          image_url: imageUrl,
          aspect_ratio: aspectRatio,
          category,
          location,
          date_captured: dateCaptured || null,
          capture_prompt: capturePrompt,
          personal_meaning: personalMeaning,
          visibility,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not publish photograph.");
      } else if (data.photograph?.id) {
        router.push(`/photographs/${data.photograph.id}`);
        router.refresh();
      } else {
        router.push("/explore");
      }
    } catch {
      setError("Network error while publishing.");
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center text-sm text-[#6f6b63]">
        Loading your studio...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-20 text-center space-y-6">
        <p className="text-[11px] uppercase tracking-[0.22em] text-[#8c6d46]">
          Contributor Studio
        </p>
        <h1 className="font-editorial text-4xl sm:text-5xl text-[#141311]">
          Sign in to share your moment
        </h1>
        <p className="text-sm sm:text-base text-[#6f6b63] leading-relaxed">
          Every photograph on BEYOND THE FRAME belongs to an authentic voice. Sign in or create a
          free profile to publish your capture and invite interpretations.
        </p>
        <div className="flex flex-wrap justify-center gap-4 pt-2">
          <Link
            href="/login?next=/upload"
            className="px-7 py-3.5 bg-[#141311] text-[#faf8f4] text-xs uppercase tracking-[0.16em]"
          >
            Sign In
          </Link>
          <Link
            href="/register"
            className="px-7 py-3.5 border border-[#141311] text-[#141311] text-xs uppercase tracking-[0.16em]"
          >
            Create Account
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-10 py-12 sm:py-16">
      <div className="border-b border-[#ddd4c6] pb-8 mb-10 space-y-2">
        <p className="text-[11px] uppercase tracking-[0.22em] text-[#8c6d46]">
          New Exhibition Entry
        </p>
        <h1 className="font-editorial text-4xl sm:text-5xl text-[#141311]">
          Share a Moment
        </h1>
        <p className="text-sm sm:text-base text-[#6f6b63] max-w-2xl">
          Offer your photograph to the community without over-explaining it. Your optional personal
          meaning stays safely veiled until you decide to reveal it.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Left: Image Dropzone */}
        <div className="lg:col-span-5 space-y-4">
          <label className="block text-[11px] uppercase tracking-[0.16em] text-[#6f6b63]">
            Photograph *
          </label>

          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) void handleFileSelected(dropped);
            }}
            className="block border border-dashed border-[#a89d8b] bg-[#f1ebe0]/50 hover:bg-[#f1ebe0] transition-colors cursor-pointer overflow-hidden"
          >
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileSelected(file);
              }}
            />

            {previewUrl || imageUrl ? (
              <div className="relative">
                <img
                  src={previewUrl || imageUrl}
                  alt="Upload preview"
                  className="w-full h-auto max-h-[520px] object-contain bg-[#141311]/5"
                />
                {uploadingImage && (
                  <div className="absolute inset-0 bg-[#faf8f4]/80 flex flex-col items-center justify-center gap-2">
                    <Loader2 className="w-6 h-6 animate-spin text-[#141311]" />
                    <span className="text-xs uppercase tracking-[0.16em]">Uploading...</span>
                  </div>
                )}
                {!uploadingImage && (
                  <div className="p-3 text-center text-xs text-[#6f6b63] border-t border-[#ddd4c6] bg-[#faf8f4]">
                    Click or drop another file to replace
                  </div>
                )}
              </div>
            ) : (
              <div className="py-20 px-6 text-center space-y-3">
                {uploadingImage ? (
                  <Loader2 className="w-8 h-8 animate-spin text-[#141311] mx-auto" />
                ) : (
                  <UploadCloud className="w-8 h-8 text-[#8c6d46] mx-auto" />
                )}
                <p className="font-editorial text-xl text-[#141311]">
                  Drop your photograph here
                </p>
                <p className="text-xs text-[#6f6b63]">
                  JPG, PNG, WebP, or AVIF up to 10 MB
                </p>
                <span className="inline-flex items-center gap-2 mt-2 px-4 py-2 border border-[#141311] text-[11px] uppercase tracking-[0.14em]">
                  <ImagePlus className="w-3.5 h-3.5" />
                  Select File
                </span>
              </div>
            )}
          </label>
        </div>

        {/* Right: Story & Metadata */}
        <div className="lg:col-span-7 space-y-6">
          <div>
            <label
              htmlFor="photo-title"
              className="block text-[11px] uppercase tracking-[0.16em] text-[#6f6b63] mb-2"
            >
              Photograph Title *
            </label>
            <input
              id="photo-title"
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Four O'Clock Landing"
              className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-4 py-3 text-sm text-[#141311] focus:outline-none focus:border-[#141311]"
            />
          </div>

          <div>
            <label
              htmlFor="photo-desc"
              className="block text-[11px] uppercase tracking-[0.16em] text-[#6f6b63] mb-2"
            >
              Short Description
            </label>
            <input
              id="photo-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="A brief note on where or when this frame happened"
              className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-4 py-3 text-sm text-[#141311] focus:outline-none focus:border-[#141311]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="photo-category"
                className="block text-[11px] uppercase tracking-[0.16em] text-[#6f6b63] mb-2"
              >
                Category *
              </label>
              <select
                id="photo-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as PhotoCategory)}
                className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-4 py-3 text-sm text-[#141311] focus:outline-none focus:border-[#141311]"
              >
                {PHOTO_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="photo-date"
                className="block text-[11px] uppercase tracking-[0.16em] text-[#6f6b63] mb-2"
              >
                Date Captured
              </label>
              <input
                id="photo-date"
                type="date"
                value={dateCaptured}
                onChange={(e) => setDateCaptured(e.target.value)}
                className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-4 py-3 text-sm text-[#141311] focus:outline-none focus:border-[#141311]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="photo-location"
                className="block text-[11px] uppercase tracking-[0.16em] text-[#6f6b63] mb-2"
              >
                Location (Optional)
              </label>
              <input
                id="photo-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., Lisbon, Kyoto, Kitchen window"
                className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-4 py-3 text-sm text-[#141311] focus:outline-none focus:border-[#141311]"
              />
            </div>

            <div>
              <label
                htmlFor="photo-visibility"
                className="block text-[11px] uppercase tracking-[0.16em] text-[#6f6b63] mb-2"
              >
                Privacy & Visibility
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "public", label: "Public", icon: Globe },
                    { id: "followers", label: "Followers", icon: Users },
                    { id: "private", label: "Private", icon: Lock },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = visibility === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setVisibility(opt.id)}
                      className={`flex items-center justify-center gap-1.5 py-2.5 text-xs border transition-colors cursor-pointer ${
                        active
                          ? "bg-[#141311] text-[#faf8f4] border-[#141311]"
                          : "bg-[#faf8f4] text-[#6f6b63] border-[#cfc5b4] hover:border-[#141311]"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="photo-prompt"
              className="block text-[11px] uppercase tracking-[0.16em] text-[#6f6b63] mb-2"
            >
              What made you capture this photograph? *
            </label>
            <textarea
              id="photo-prompt"
              rows={3}
              required
              value={capturePrompt}
              onChange={(e) => setCapturePrompt(e.target.value)}
              placeholder="Describe the light, sound, or sudden impulse that made you raise the lens..."
              className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-4 py-3 text-sm text-[#141311] focus:outline-none focus:border-[#141311]"
            />
          </div>

          <div className="bg-[#f1ebe0]/60 border border-[#ddd4c6] p-5 space-y-2">
            <label
              htmlFor="photo-meaning"
              className="block text-[11px] uppercase tracking-[0.16em] text-[#8c6d46]"
            >
              What does this photograph mean to you? (Optional)
            </label>
            <p className="text-xs text-[#6f6b63]">
              We keep this hidden by default so visitors see the image freely. Once interpretations
              arrive, you can reveal your meaning on the photograph page.
            </p>
            <textarea
              id="photo-meaning"
              rows={3}
              value={personalMeaning}
              onChange={(e) => setPersonalMeaning(e.target.value)}
              placeholder="Your private reflection or memory behind this capture..."
              className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-4 py-3 text-sm text-[#141311] focus:outline-none focus:border-[#141311] mt-2"
            />
          </div>

          {error && (
            <div className="border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-4 pt-2">
            <Link
              href="/explore"
              className="px-5 py-3 text-xs uppercase tracking-[0.14em] text-[#6f6b63] hover:text-[#141311]"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting || uploadingImage}
              className="inline-flex items-center gap-2.5 bg-[#141311] text-[#faf8f4] px-8 py-3.5 text-xs uppercase tracking-[0.16em] hover:bg-[#2a2824] disabled:opacity-50 cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{submitting ? "Publishing..." : "Publish to Gallery"}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
