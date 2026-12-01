"use client";

import React, { useState } from "react";
import { Flag, X } from "lucide-react";
import { REPORT_REASONS } from "@/lib/constants";

interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetType: "photograph" | "interpretation" | "comment" | "profile";
  targetId: string;
  targetLabel: string;
}

export function ReportModal({
  isOpen,
  onClose,
  targetType,
  targetId,
  targetLabel,
}: ReportModalProps) {
  const [reason, setReason] = useState<string>(REPORT_REASONS[0]);
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target_type: targetType,
          target_id: targetId,
          reason,
          details,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Could not submit report." });
      } else {
        setFeedback({
          type: "ok",
          text: data.message || "Report received. Thank you for protecting the community.",
        });
        setDetails("");
      }
    } catch {
      setFeedback({ type: "error", text: "Network error submitting report." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#141311]/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[#faf8f4] border border-[#ddd4c6] max-w-md w-full p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Flag className="w-4 h-4 text-[#8c6d46]" />
            <h3 className="font-editorial text-xl font-semibold text-[#141311]">
              Moderation & Safety Report
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-[#6f6b63] hover:text-[#141311] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-[#6f6b63] leading-relaxed">
          Reporting <span className="text-[#141311] font-medium">{targetLabel}</span>. Reports help
          keep BEYOND THE FRAME respectful and safe.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-2">
              Reason
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-3 py-2.5 text-sm text-[#141311] focus:outline-none focus:border-[#141311]"
            >
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-2">
              Additional Context (Optional)
            </label>
            <textarea
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Share any context for our review..."
              className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-3 py-2.5 text-sm text-[#141311] focus:outline-none focus:border-[#141311]"
            />
          </div>

          {feedback && (
            <p
              className={`text-xs p-3 border ${
                feedback.type === "ok"
                  ? "bg-[#f1ebe0] border-[#8c6d46] text-[#141311]"
                  : "bg-red-50 border-red-200 text-red-800"
              }`}
            >
              {feedback.text}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs uppercase tracking-[0.14em] text-[#6f6b63] hover:text-[#141311] cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 bg-[#141311] text-[#faf8f4] text-xs uppercase tracking-[0.14em] hover:bg-[#2a2824] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? "Submitting..." : "Submit Report"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
