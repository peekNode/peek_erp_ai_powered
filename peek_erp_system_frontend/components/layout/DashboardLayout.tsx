"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { usePathname } from "next/navigation";
import { Sidebar } from "./Sidebar";
import { TopNav } from "./TopNav";
import { motion, AnimatePresence } from "framer-motion";
import { useBusinessStore } from "@/store/business.store";
import { useAuthStore } from "@/store/authStore";
import { RouteGuard } from "@/components/auth/RouteGuard";
import { SubscriptionBanner } from "@/components/subscription/SubscriptionBanner";
import { AssistantPanel } from "@/components/ai/AssistantPanel";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const fetchBusinessContext = useBusinessStore((state) => state.fetchContext);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const accessToken = useAuthStore((state) => state.accessToken);
  const userId = useAuthStore((state) => state.user?.id);
  const contextReady = useBusinessStore((state) => state.contextReady);
  const businessId = useBusinessStore((state) => state.activeBusiness?.uuid);
  const branchId = useBusinessStore((state) => state.activeBranch?.uuid);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isHydrated || !isAuthenticated || !accessToken) return;
    // Resolve the business/branch for the *current* user (re-run when the user changes)
    fetchBusinessContext();
  }, [fetchBusinessContext, isAuthenticated, isHydrated, accessToken, userId]);

  // Data is tenant-specific: refetch everything when the business or branch changes,
  // so nothing loaded under the previous context (or before it resolved) is shown.
  const lastScope = useRef<string | null>(null);
  useEffect(() => {
    if (!contextReady) return;
    const scope = `${businessId ?? ""}|${branchId ?? ""}`;
    if (lastScope.current !== null && lastScope.current !== scope) {
      queryClient.invalidateQueries();
    }
    lastScope.current = scope;
  }, [contextReady, businessId, branchId, queryClient]);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background text-foreground antialiased selection:bg-primary/20 selection:text-primary">
      {/* 
        Sidebar sits on the left. 
        Assuming Sidebar component handles its own fixed width and border-r.
      */}
      <Sidebar />

      {/* Main Workspace Area */}
      <div className="relative flex min-w-0 flex-1 flex-col bg-muted/10">
        {/* Subtle top ambient glow - Much more professional than heavy radial gradients */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-primary/[0.03] to-transparent dark:from-primary/[0.05]" />

        {/* Top Navigation */}
        <TopNav />
        {contextReady && <SubscriptionBanner />}

        {/* 
          Scrollable Content Container 
          Features custom macOS-style elegant scrollbars instead of hiding them completely.
        */}
        <main
          id="main-scroll-area"
          className="flex-1 overflow-y-auto overflow-x-hidden scroll-smooth
            [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar]:h-2
            [&::-webkit-scrollbar-track]:bg-transparent
            [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border/60 
            hover:[&::-webkit-scrollbar-thumb]:bg-border
            dark:[&::-webkit-scrollbar-thumb]:bg-zinc-700 dark:hover:[&::-webkit-scrollbar-thumb]:bg-zinc-600"
        >
          {/* Framer Motion Page Transitions */}
          <AnimatePresence mode="wait" initial={false}>
            <RouteGuard>
              {!contextReady ? (
                <div className="flex h-[60vh] items-center justify-center text-muted-foreground">
                  <Loader2 className="h-6 w-6 animate-spin" />
                </div>
              ) : (
              <motion.div
                key={pathname}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{
                  type: "spring",
                  stiffness: 300,
                  damping: 30,
                  mass: 0.8,
                }}
                className="mx-auto w-full max-w-[1600px] p-4 sm:p-6 md:p-8"
              >
                {children}
              </motion.div>
              )}
            </RouteGuard>
          </AnimatePresence>
        </main>
      </div>

      {contextReady && <AssistantPanel />}
    </div>
  );
}
