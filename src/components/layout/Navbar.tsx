"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Camera,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  User as UserIcon,
  X,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Avatar } from "@/components/ui/Avatar";

function timeAgo(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, notifications, unreadCount, markAllNotificationsRead, logout } = useAuth();
  const [mobileOpenPath, setMobileOpenPath] = useState<string | null>(null);
  const [notifOpenPath, setNotifOpenPath] = useState<string | null>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const mobileOpen = mobileOpenPath === pathname;
  const notifOpen = notifOpenPath === pathname;

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpenPath(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = async () => {
    await logout();
    router.push("/");
    router.refresh();
  };

  const navLinks = [
    { href: "/explore", label: "Explore", icon: Compass },
    { href: "/upload", label: "Share Moment", icon: Camera },
    ...(user ? [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard }] : []),
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#faf8f4]/92 backdrop-blur-md border-b border-[#ddd4c6]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 h-16 sm:h-20 flex items-center justify-between gap-4">
        {/* Masthead Brand */}
        <Link href="/" className="group flex items-baseline gap-3 shrink-0">
          <span className="font-editorial text-xl sm:text-2xl tracking-[0.06em] font-semibold text-[#141311]">
            BEYOND THE FRAME
          </span>
          <span className="hidden lg:inline-block text-[11px] uppercase tracking-[0.2em] text-[#6f6b63] border-l border-[#ddd4c6] pl-3">
            Perspectives in Light
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-8">
          {navLinks.map((item) => {
            const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`text-xs uppercase tracking-[0.16em] transition-colors py-1 border-b ${
                  active
                    ? "text-[#141311] border-[#141311] font-medium"
                    : "text-[#6f6b63] border-transparent hover:text-[#141311]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          {!loading && user ? (
            <>
              {/* Notifications */}
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => setNotifOpenPath((prev) => (prev === pathname ? null : pathname))}
                  aria-label="Notifications"
                  className="relative p-2 rounded-full text-[#2a2824] hover:bg-[#f1ebe0] transition-colors cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#8c6d46] ring-2 ring-[#faf8f4]" />
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-[#faf8f4] border border-[#ddd4c6] shadow-xl rounded-sm overflow-hidden z-50">
                    <div className="px-4 py-3 border-b border-[#ddd4c6] flex items-center justify-between bg-[#f1ebe0]/60">
                      <span className="text-xs uppercase tracking-[0.16em] font-medium text-[#141311]">
                        Notifications
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="text-[11px] text-[#8c6d46] hover:text-[#141311] underline cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-[#ede6da]">
                      {notifications.length === 0 ? (
                        <p className="p-6 text-center text-xs text-[#6f6b63]">
                          No new perspectives or interactions yet.
                        </p>
                      ) : (
                        notifications.slice(0, 10).map((n) => (
                          <Link
                            key={n.id}
                            href={n.photograph_id ? `/photographs/${n.photograph_id}` : "/dashboard"}
                            onClick={() => setNotifOpenPath(null)}
                            className={`flex items-start gap-3 p-3.5 hover:bg-[#f1ebe0]/50 transition-colors ${
                              !n.is_read ? "bg-[#f1ebe0]/35" : ""
                            }`}
                          >
                            <Avatar
                              src={n.actor?.avatar_url}
                              name={n.actor?.display_name ?? "Member"}
                              size="sm"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-xs text-[#141311] leading-relaxed">{n.message}</p>
                              <span className="text-[11px] text-[#6f6b63]">
                                {timeAgo(n.created_at)}
                              </span>
                            </div>
                          </Link>
                        ))
                      )}
                    </div>
                    <Link
                      href="/dashboard?tab=notifications"
                      onClick={() => setNotifOpenPath(null)}
                      className="block text-center py-2.5 text-[11px] uppercase tracking-[0.14em] text-[#6f6b63] hover:text-[#141311] border-t border-[#ddd4c6] bg-[#faf8f4]"
                    >
                      View all activity
                    </Link>
                  </div>
                )}
              </div>

              {/* Profile Link */}
              <Link
                href={`/profile/${user.username}`}
                className="hidden sm:flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-full border border-[#ddd4c6] hover:border-[#141311] transition-colors bg-[#faf8f4]"
              >
                <Avatar src={user.avatar_url} name={user.display_name} size="xs" />
                <span className="text-xs font-medium text-[#141311]">@{user.username}</span>
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="hidden sm:inline-flex p-2 rounded-full text-[#6f6b63] hover:text-[#141311] hover:bg-[#f1ebe0] transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          ) : !loading ? (
            <div className="hidden sm:flex items-center gap-3">
              <Link
                href="/login"
                className="text-xs uppercase tracking-[0.14em] text-[#2a2824] hover:text-[#141311] px-3 py-2"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="text-xs uppercase tracking-[0.14em] bg-[#141311] text-[#faf8f4] px-4 py-2.5 hover:bg-[#2a2824] transition-colors"
              >
                Join Community
              </Link>
            </div>
          ) : (
            <div className="w-20 h-8 bg-[#f1ebe0] animate-pulse rounded-full" />
          )}

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileOpenPath((prev) => (prev === pathname ? null : pathname))}
            aria-label="Toggle Menu"
            className="md:hidden p-2 text-[#141311] hover:bg-[#f1ebe0] rounded-sm cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#ddd4c6] bg-[#faf8f4] px-5 py-6 space-y-4">
          <div className="flex flex-col space-y-3">
            {navLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center gap-3 py-2 text-sm tracking-wide text-[#141311]"
                >
                  <Icon className="w-4 h-4 text-[#6f6b63]" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            {user ? (
              <>
                <Link
                  href={`/profile/${user.username}`}
                  className="flex items-center gap-3 py-2 text-sm text-[#141311]"
                >
                  <UserIcon className="w-4 h-4 text-[#6f6b63]" />
                  <span>Profile (@{user.username})</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-3 py-2 text-sm text-[#6f6b63] text-left cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <div className="pt-3 border-t border-[#ddd4c6] flex gap-3">
                <Link
                  href="/login"
                  className="flex-1 text-center py-2.5 border border-[#141311] text-xs uppercase tracking-[0.14em]"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="flex-1 text-center py-2.5 bg-[#141311] text-[#faf8f4] text-xs uppercase tracking-[0.14em]"
                >
                  Join
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
