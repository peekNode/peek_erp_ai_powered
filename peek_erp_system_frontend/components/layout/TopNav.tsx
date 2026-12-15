"use client";

import { useState, useRef, useEffect } from "react";
import {
  Bell,
  Search,
  Settings,
  LogOut,
  UserCircle,
  Building2,
  Store,
  Menu,
  X,
  Layers,
} from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { useNotificationStore } from "@/store/notification.store";
import { BusinessBranchSelector } from "./BusinessBranchSelector";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/utils/cn";
import { ROUTES } from "@/constants/routes";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { useBusinessStore } from "@/store/business.store";
import { useUIStore } from "@/store/ui.store";

export function TopNav() {
  const { user } = useAuthStore();
  const { logout } = useAuth();
  const {
    notifications,
    unreadCount,
    fetchNotifications,
    markAsRead,
    markAllAsRead,
  } = useNotificationStore();
  const { activeBusiness, activeBranch } = useBusinessStore();
  const { mobileMenuOpen, toggleMobileMenu } = useUIStore();

  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node))
        setShowNotifications(false);
      if (profileRef.current && !profileRef.current.contains(e.target as Node))
        setShowProfile(false);
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const userInitials =
    `${user?.firstName?.[0] || ""}${user?.lastName?.[0] || ""}` || "U";
  const recentNotifications = notifications.slice(0, 5);

  return (
    <>
      <header
        style={{ fontFamily: "'DM Sans', sans-serif" }}
        className="sticky top-0 z-30 flex h-[60px] w-full flex-shrink-0 items-center gap-3 border-b border-topnav-border bg-topnav px-4 backdrop-blur-xl sm:px-5"
      >
        {/* ── Mobile menu toggle ── */}
        <button
          onClick={toggleMobileMenu}
          className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground transition-all lg:hidden flex-shrink-0"
        >
          <AnimatePresence mode="wait">
            {mobileMenuOpen ? (
              <motion.div
                key="close"
                initial={{ rotate: -90, opacity: 0 }}
                animate={{ rotate: 0, opacity: 1 }}
                exit={{ rotate: 90, opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                <X className="h-4 w-4" />
              </motion.div>
            ) : (
              <motion.div
                key="menu"
                initial={{ rotate: 90, opacity: 0 }}
                animate={{ rotate: 0, opacity: 1 }}
                exit={{ rotate: -90, opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                <Menu className="h-4 w-4" />
              </motion.div>
            )}
          </AnimatePresence>
        </button>

        {/* ── Search ── */}
        <div className="flex flex-1 items-center gap-3 min-w-0">
          <div className="group relative hidden w-full max-w-[320px] sm:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60 transition-colors group-focus-within:text-primary" />
            <input
              type="text"
              placeholder="Search everything..."
              className="w-full h-9 rounded-lg border border-topnav-border bg-muted/30 pl-9 pr-4 text-[13px] text-foreground placeholder-muted-foreground/50 outline-none transition-all focus:border-primary/40 focus:bg-background focus:ring-2 focus:ring-primary/10"
            />
          </div>

          {/* Mobile search icon */}
          <button className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground transition-all sm:hidden flex-shrink-0">
            <Search className="h-3.5 w-3.5" />
          </button>

          {/* Active context pill */}
          <div className="hidden xl:flex items-center gap-2 rounded-full border border-topnav-border bg-muted/40 px-3.5 py-1.5">
            <Building2 className="h-3 w-3 text-primary flex-shrink-0" />
            <span className="text-[11px] font-medium text-foreground/80 truncate max-w-[110px]">
              {activeBusiness?.name ?? "No Business"}
            </span>
            <span className="text-muted-foreground/30 text-[10px]">/</span>
            <Store className="h-3 w-3 text-secondary flex-shrink-0" />
            <span className="text-[11px] text-muted-foreground truncate max-w-[90px]">
              {activeBranch?.name ?? "No Branch"}
            </span>
          </div>
        </div>

        {/* ── Right actions ── */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
          <div className="hidden lg:block">
            <BusinessBranchSelector />
          </div>

          <div className="hidden sm:block w-px h-5 bg-topnav-border" />

          <ThemeSwitcher />

          {/* ── Notifications ── */}
          <div className="relative" ref={notifRef}>
            <button
              onClick={() => {
                setShowNotifications(!showNotifications);
                setShowProfile(false);
              }}
              className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-topnav-border bg-muted/30 text-muted-foreground hover:bg-muted hover:text-foreground transition-all"
            >
              <Bell className="h-3.5 w-3.5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground border-2 border-background">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {showNotifications && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  transition={{ duration: 0.18, ease: "circOut" }}
                  className="absolute right-0 top-full z-50 mt-2.5 w-80 overflow-hidden rounded-2xl border border-border bg-popover shadow-2xl"
                >
                  {/* Header */}
                  <div className="flex items-center justify-between px-4 py-3 border-b border-border/50">
                    <div>
                      <p className="text-[13px] font-medium text-foreground">
                        Notifications
                      </p>
                      {unreadCount > 0 && (
                        <p className="text-[10px] uppercase tracking-widest text-primary mt-0.5">
                          {unreadCount} unread
                        </p>
                      )}
                    </div>
                    {unreadCount > 0 && (
                      <button
                        onClick={() => markAllAsRead()}
                        className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground hover:text-primary transition-colors"
                      >
                        Clear all
                      </button>
                    )}
                  </div>

                  {/* List */}
                  <div className="max-h-72 overflow-y-auto divide-y divide-border/30">
                    {recentNotifications.length === 0 ? (
                      <div className="flex flex-col items-center justify-center gap-2 py-10">
                        <Bell className="w-7 h-7 text-muted-foreground/20" />
                        <p className="text-xs text-muted-foreground">
                          No new notifications
                        </p>
                      </div>
                    ) : (
                      recentNotifications.map((n, i) => (
                        <div
                          key={n.uuid || n.id || `notif-${i}`}
                          onClick={() => markAsRead(n.uuid || n.id)}
                          className={cn(
                            "flex items-start gap-3 px-4 py-3.5 cursor-pointer transition-colors hover:bg-muted/40",
                            !n.isRead && "bg-primary/5",
                          )}
                        >
                          {!n.isRead && (
                            <div className="mt-1.5 w-1.5 h-1.5 rounded-full bg-primary flex-shrink-0" />
                          )}
                          <div
                            className={cn("min-w-0", n.isRead && "ml-[18px]")}
                          >
                            <p className="text-[12px] font-medium text-foreground leading-tight truncate">
                              {n.title}
                            </p>
                            <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2 leading-relaxed">
                              {n.body}
                            </p>
                            <p className="text-[10px] text-muted-foreground/40 mt-1.5">
                              {new Date(n.createdAt).toLocaleDateString(
                                undefined,
                                {
                                  month: "short",
                                  day: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                },
                              )}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Footer */}
                  <div className="border-t border-border/50 px-4 py-2.5">
                    <Link
                      href={ROUTES.NOTIFICATIONS}
                      onClick={() => setShowNotifications(false)}
                      className="block text-center text-[11px] font-medium text-primary hover:underline transition-colors py-0.5"
                    >
                      View all notifications
                    </Link>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* ── Profile ── */}
          <div className="relative" ref={profileRef}>
            <button
              onClick={() => {
                setShowProfile(!showProfile);
                setShowNotifications(false);
              }}
              className="flex items-center gap-2 rounded-xl p-1 hover:bg-muted/40 transition-all group"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-[11px] font-semibold text-primary group-hover:scale-105 transition-transform">
                {userInitials}
              </div>
            </button>

            <AnimatePresence>
              {showProfile && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  transition={{ duration: 0.18, ease: "circOut" }}
                  className="absolute right-0 top-full z-50 mt-2.5 w-60 overflow-hidden rounded-2xl border border-border bg-popover shadow-2xl"
                >
                  {/* User info */}
                  <div className="px-4 py-4 border-b border-border/50 bg-muted/20">
                    <div className="flex flex-col items-center text-center gap-2.5">
                      <div className="w-14 h-14 rounded-xl border border-primary/25 bg-primary/15 flex items-center justify-center text-primary text-lg font-semibold">
                        {userInitials}
                      </div>
                      <div>
                        <p className="text-[13px] font-medium text-foreground truncate">
                          {user?.firstName} {user?.lastName}
                        </p>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-primary/70 mt-0.5 font-bold">
                          {user?.roles?.[0] || "Member"}
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-1 truncate">
                          {user?.email}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Menu items */}
                  <div className="p-1.5 space-y-0.5">
                    <Link
                      href={ROUTES.SYSTEM.SETTINGS}
                      onClick={() => setShowProfile(false)}
                      className="flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] text-muted-foreground hover:bg-muted hover:text-foreground transition-all group"
                    >
                      <UserCircle className="w-3.5 h-3.5 group-hover:text-primary transition-colors" />
                      My Account
                    </Link>
                    <Link
                      href={ROUTES.SYSTEM.SETTINGS}
                      onClick={() => setShowProfile(false)}
                      className="flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] text-muted-foreground hover:bg-muted hover:text-foreground transition-all group"
                    >
                      <Settings className="w-3.5 h-3.5 group-hover:text-primary transition-colors" />
                      Preferences
                    </Link>
                  </div>

                  {/* Logout */}
                  <div className="p-1.5 border-t border-border/50">
                    <button
                      onClick={() => {
                        logout();
                        setShowProfile(false);
                      }}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[13px] text-destructive/70 font-medium hover:bg-destructive/10 hover:text-destructive transition-all group"
                    >
                      <LogOut className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                      Sign Out
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </header>
    </>
  );
}
