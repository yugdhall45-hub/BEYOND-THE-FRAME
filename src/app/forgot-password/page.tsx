"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"request" | "confirm" | "done">("request");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not process request.");
      } else {
        setMessage(data.message);
        if (data.resetToken) {
          setResetToken(data.resetToken);
          setStep("confirm");
        }
      }
    } catch {
      setError("Network error.");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: resetToken, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not reset password.");
      } else {
        setStep("done");
      }
    } catch {
      setError("Network error.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 py-16 sm:py-24">
      <div className="border border-[#ddd4c6] bg-[#faf8f4] p-8 sm:p-10 space-y-6">
        <div className="space-y-2 text-center">
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#8c6d46]">
            Account Recovery
          </p>
          <h1 className="font-editorial text-4xl text-[#141311]">Reset Password</h1>
        </div>

        {step === "request" && (
          <form onSubmit={handleRequest} className="space-y-5">
            <p className="text-xs text-[#6f6b63] leading-relaxed">
              Enter the email address associated with your profile to receive a password reset
              token.
            </p>
            <div>
              <label
                htmlFor="fp-email"
                className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-2"
              >
                Email Address
              </label>
              <input
                id="fp-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-4 py-3 text-sm focus:outline-none focus:border-[#141311]"
              />
            </div>

            {message && (
              <p className="text-xs bg-[#f1ebe0] border border-[#8c6d46] p-3 text-[#141311]">
                {message}
              </p>
            )}
            {error && (
              <p className="text-xs bg-red-50 border border-red-200 p-3 text-red-800">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 bg-[#141311] text-[#faf8f4] py-3.5 text-xs uppercase tracking-[0.16em] cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Send Reset Instructions</span>
            </button>
          </form>
        )}

        {step === "confirm" && (
          <form onSubmit={handleConfirm} className="space-y-5">
            <p className="text-xs text-[#6f6b63] bg-[#f1ebe0]/70 border border-[#ddd4c6] p-3">
              Your local reset token has been generated and pre-filled below. Choose a new
              password to complete recovery.
            </p>
            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-2">
                Reset Token
              </label>
              <input
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-3 py-2.5 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] mb-2">
                New Password (min 6 characters)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full bg-[#faf8f4] border border-[#cfc5b4] px-4 py-3 text-sm"
              />
            </div>
            {error && (
              <p className="text-xs bg-red-50 border border-red-200 p-3 text-red-800">{error}</p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#141311] text-[#faf8f4] py-3.5 text-xs uppercase tracking-[0.16em] cursor-pointer"
            >
              {loading ? "Updating..." : "Set New Password"}
            </button>
          </form>
        )}

        {step === "done" && (
          <div className="space-y-5 text-center">
            <p className="text-sm text-[#141311]">
              Your password has been updated. You can now sign in with your new credentials.
            </p>
            <Link
              href="/login"
              className="inline-block w-full bg-[#141311] text-[#faf8f4] py-3.5 text-xs uppercase tracking-[0.16em]"
            >
              Go to Sign In
            </Link>
          </div>
        )}

        <p className="text-center text-xs text-[#6f6b63]">
          <Link href="/login" className="underline hover:text-[#141311]">
            Back to Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
