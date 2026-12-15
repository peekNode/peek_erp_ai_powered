"use client";

import * as React from "react";
import { useState, useRef, useEffect } from "react";
import {
  Building2,
  Store,
  Check,
  ChevronsUpDown,
  ChevronRight,
} from "lucide-react";
import { useBusinessStore } from "@/store/business.store";
import { cn } from "@/utils/cn";
import { motion, AnimatePresence } from "framer-motion";

/**
 * Helper to get initials for the beautiful avatars
 */
const getInitials = (name: string) => {
  if (!name) return "B";
  return name.substring(0, 2).toUpperCase();
};

export function BusinessBranchSelector() {
  const {
    activeBusiness,
    activeBranch,
    availableBusinesses,
    availableBranches,
    setActiveBusiness,
    setActiveBranch,
  } = useBusinessStore();

  const [activeMenu, setActiveMenu] = useState<"business" | "branch" | null>(
    null,
  );
  const containerRef = useRef<HTMLDivElement>(null);

  // Unified click-outside handler
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setActiveMenu(null);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  if (availableBusinesses.length === 0) return null;

  const isBranchDisabled = availableBranches.length <= 1;

  return (
    <div className="relative inline-flex items-center" ref={containerRef}>
      {/* 🧩 Unified Control Pill */}
      <div
        className={cn(
          "flex items-center rounded-lg border bg-background shadow-sm transition-all duration-200",
          activeMenu
            ? "border-primary/40 ring-4 ring-primary/10"
            : "border-border/60 hover:border-border",
        )}
      >
        {/* Business Trigger */}
        <button
          onClick={() =>
            setActiveMenu(activeMenu === "business" ? null : "business")
          }
          className={cn(
            "group flex h-9 items-center gap-2 rounded-l-lg px-3 text-sm font-medium transition-colors hover:bg-muted/50 focus:outline-none",
            activeMenu === "business" && "bg-muted/80 text-foreground",
          )}
        >
          <div className="flex h-5 w-5 items-center justify-center rounded-[4px] bg-primary/10 text-[10px] font-bold text-primary">
            {getInitials(activeBusiness?.name || "")}
          </div>
          <span className="max-w-[140px] truncate text-foreground/90 group-hover:text-foreground">
            {activeBusiness?.name ?? "Select Business"}
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 text-muted-foreground/50 transition-colors group-hover:text-muted-foreground" />
        </button>

        {/* Divider */}
        <div className="flex h-9 items-center bg-transparent px-1">
          <ChevronRight className="h-4 w-4 text-muted-foreground/30" />
        </div>

        {/* Branch Trigger */}
        <button
          onClick={() =>
            !isBranchDisabled &&
            setActiveMenu(activeMenu === "branch" ? null : "branch")
          }
          disabled={isBranchDisabled}
          className={cn(
            "group flex h-9 items-center gap-2 rounded-r-lg px-3 text-sm font-medium transition-colors focus:outline-none",
            isBranchDisabled
              ? "cursor-default opacity-80"
              : "hover:bg-muted/50",
            activeMenu === "branch" && "bg-muted/80 text-foreground",
          )}
        >
          <Store
            className={cn(
              "h-4 w-4 transition-colors",
              activeMenu === "branch"
                ? "text-foreground"
                : "text-muted-foreground/70 group-hover:text-foreground/90",
            )}
          />
          <span className="max-w-[120px] truncate text-foreground/90 group-hover:text-foreground">
            {activeBranch?.name ?? "Select Branch"}
          </span>
          {!isBranchDisabled && (
            <ChevronsUpDown className="h-3.5 w-3.5 text-muted-foreground/50 transition-colors group-hover:text-muted-foreground" />
          )}
        </button>
      </div>

      {/* 🚀 Popovers */}
      <AnimatePresence>
        {activeMenu === "business" && (
          <motion.div
            initial={{ opacity: 0, y: 4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 400, damping: 30 }}
            className="absolute left-0 top-[calc(100%+8px)] z-50 w-[280px] origin-top-left rounded-xl border border-border/50 bg-popover p-1.5 shadow-xl shadow-black/5"
          >
            <div className="mb-1 flex items-center px-2 py-1.5 text-xs font-medium text-muted-foreground">
              <Building2 className="mr-2 h-3.5 w-3.5" />
              Switch Workspace
            </div>
            <div className="space-y-0.5">
              {availableBusinesses.map((biz) => {
                const isActive = activeBusiness?.uuid === biz.uuid;
                return (
                  <button
                    key={biz.uuid}
                    onClick={() => {
                      setActiveBusiness(biz);
                      setActiveMenu(null);
                    }}
                    className={cn(
                      "flex w-full items-center justify-between rounded-md px-2 py-2 text-sm transition-all focus:outline-none",
                      isActive
                        ? "bg-primary/5 text-primary border-l-2 border-primary rounded-l-none"
                        : "text-foreground/80 hover:bg-muted hover:text-foreground focus:bg-muted",
                    )}
                  >
                    <div className="flex items-center gap-2.5 overflow-hidden">
                      <div
                        className={cn(
                          "flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] text-[11px] font-bold",
                          isActive
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted-foreground/10 text-muted-foreground",
                        )}
                      >
                        {getInitials(biz.name)}
                      </div>
                      <span className="truncate font-medium">{biz.name}</span>
                    </div>
                    {isActive && <Check className="h-4 w-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}

        {activeMenu === "branch" && !isBranchDisabled && (
          <motion.div
            initial={{ opacity: 0, y: 4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 400, damping: 30 }}
            // Aligned slightly to the right to visually match the branch trigger
            className="absolute left-1/3 top-[calc(100%+8px)] z-50 w-[240px] origin-top-left rounded-xl border border-border/50 bg-popover p-1.5 shadow-xl shadow-black/5"
          >
            <div className="mb-1 flex items-center px-2 py-1.5 text-xs font-medium text-muted-foreground">
              <Store className="mr-2 h-3.5 w-3.5" />
              Select Location
            </div>
            <div className="space-y-0.5">
              {availableBranches.map((branch) => {
                const isActive = activeBranch?.uuid === branch.uuid;
                return (
                  <button
                    key={branch.uuid}
                    onClick={() => {
                      setActiveBranch(branch);
                      setActiveMenu(null);
                    }}
                    className={cn(
                      "flex w-full items-center justify-between rounded-md px-2 py-2 text-sm transition-all focus:outline-none",
                      isActive
                        ? "bg-primary/5 text-primary font-medium border-l-2 border-primary rounded-l-none"
                        : "text-foreground/80 hover:bg-muted hover:text-foreground focus:bg-muted",
                    )}
                  >
                    <span className="truncate pl-1">{branch.name}</span>
                    {isActive && <Check className="h-4 w-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
