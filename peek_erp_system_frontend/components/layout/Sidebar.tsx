"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Barcode,
  LayoutDashboard,
  Building2,
  Users,
  ShieldCheck,
  ShieldAlert,
  Settings,
  Package,
  ShoppingCart,
  TrendingUp,
  Wallet,
  UserCircle,
  Truck,
  Bell,
  CreditCard,
  FileCheck,
  Banknote,
  ChevronRight,
  LogOut,
  ChevronLeft,
  GitBranch,
  Store,
  Layers,
  Zap,
  Sparkles,
  Inbox,
} from "lucide-react";
import { cn } from "@/utils/cn";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/hooks/useAuth";
import { useUIStore } from "@/store/ui.store";
import { useNotificationStore } from "@/store/notification.store";
import { useBusinessStore } from "@/store/business.store";
import { usePermission } from "@/hooks/usePermission";
import { useAiActions } from "@/hooks/useAi";

interface SidebarItem {
  name: string;
  href: string;
  icon: React.ElementType;
  badge?: number;
  exact?: boolean;
  requiredPermission?: string;
  requiredRole?: string;
}

interface SidebarGroup {
  group: string;
  items: SidebarItem[];
}

const sidebarItems: SidebarGroup[] = [
  {
    group: "Overview",
    items: [
      { name: "Dashboard", href: ROUTES.DASHBOARD.HOME, icon: LayoutDashboard },
      {
        name: "Peek Intelligence",
        href: ROUTES.DASHBOARD.INTELLIGENCE,
        icon: Sparkles,
        requiredPermission: "BACKEND:AI:ASSISTANT:READ",
      },
      {
        name: "Analytics",
        href: ROUTES.DASHBOARD.ANALYTICS,
        icon: TrendingUp,
        requiredPermission: "daily_analytics:daily_analytics:read",
      },
      {
        name: "Reports",
        href: ROUTES.DASHBOARD.REPORTS,
        icon: Zap,
        requiredPermission: "BACKEND:RETAIL:REPORT:READ",
      },
    ],
  },
  {
    group: "Retail Core",
    items: [
      {
        name: "Make Sale",
        href: ROUTES.BUSINESS.SALES,
        icon: ShoppingCart,
        requiredPermission: "sales:sales:read",
      },
      {
        name: "Products",
        href: ROUTES.BUSINESS.PRODUCTS,
        icon: Store,
        exact: true,
        requiredPermission: "product:product:list",
      },
      {
        name: "Labels & Price Tags",
        href: ROUTES.BUSINESS.LABELS,
        icon: Barcode,
        requiredPermission: "product:product:list",
      },
      {
        name: "Inventory",
        href: ROUTES.BUSINESS.INVENTORY,
        icon: Package,
        requiredPermission: "current_stock:current_stock:list",
      },
      {
        name: "Purchases",
        href: ROUTES.BUSINESS.PURCHASES,
        icon: Truck,
        requiredPermission: "purchase:purchase:list",
      },
      {
        name: "Hire Purchase",
        href: ROUTES.BUSINESS.INSTALLMENTS,
        icon: Layers,
      },
    ],
  },
  {
    group: "CRM",
    items: [
      {
        name: "Customers",
        href: ROUTES.BUSINESS.CUSTOMERS,
        icon: UserCircle,
        requiredPermission: "customer:customer:list",
      },
      {
        name: "Suppliers",
        href: ROUTES.BUSINESS.SUPPLIERS,
        icon: Users,
        requiredPermission: "supplier:supplier:list",
      },
    ],
  },
  {
    group: "Finance",
    items: [
      {
        name: "Overview",
        href: ROUTES.BUSINESS.FINANCE,
        icon: Wallet,
        exact: true,
        requiredPermission: "cash_transaction:cash_transaction:read",
      },
      {
        name: "Credits",
        href: ROUTES.BUSINESS.FINANCE_CREDITS,
        icon: CreditCard,
        requiredPermission: "cash_transaction:cash_transaction:read",
      },
      {
        name: "Cheques",
        href: ROUTES.BUSINESS.FINANCE_CHEQUES,
        icon: FileCheck,
        requiredPermission: "cash_transaction:cash_transaction:read",
      },
      {
        name: "Cash",
        href: ROUTES.BUSINESS.FINANCE_CASH,
        icon: Banknote,
        requiredPermission: "cash_transaction:cash_transaction:read",
      },
      {
        name: "Banks",
        href: ROUTES.BUSINESS.FINANCE_BANKS,
        icon: Building2,
        requiredPermission: "cash_transaction:cash_transaction:read",
      },
    ],
  },
  {
    group: "Administration",
    items: [
      {
        name: "Businesses",
        href: ROUTES.SYSTEM.BUSINESSES,
        icon: Building2,
        requiredPermission: "business:business:list",
      },
      {
        name: "Branches",
        href: ROUTES.SYSTEM.BRANCHES,
        icon: GitBranch,
        requiredPermission: "branch:branch:list",
      },
      {
        name: "Users",
        href: ROUTES.SYSTEM.USERS,
        icon: Users,
        requiredPermission: "user:user:list",
      },
      {
        name: "Roles & RBAC",
        href: ROUTES.SYSTEM.ROLES,
        icon: ShieldCheck,
        requiredPermission: "BACKEND:ADMINISTRATION:ROLE:LIST",
      },
      {
        name: "System Registry",
        href: ROUTES.SYSTEM.PERMISSIONS,
        icon: ShieldAlert,
        requiredPermission: "BACKEND:ADMINISTRATION:PERMISSION:LIST",
      },
      {
        name: "Subscriptions",
        href: ROUTES.SYSTEM.SUBSCRIPTIONS,
        icon: CreditCard,
        requiredPermission: "subscription:subscription:list",
      },
      { name: "Requests", href: ROUTES.SYSTEM.REQUESTS, icon: Inbox },
      { name: "Notifications", href: ROUTES.NOTIFICATIONS, icon: Bell },
      { name: "Settings", href: ROUTES.SYSTEM.SETTINGS, icon: Settings },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout, can, is } = useAuth();
  const { canAccessRoute, isLoadingPermissions } = usePermission();
  const { sidebarCollapsed, toggleSidebar, mobileMenuOpen, setMobileMenuOpen } =
    useUIStore();
  const { unreadCount } = useNotificationStore();
  const { data: drafts } = useAiActions({ open: true }, can("BACKEND:AI:ACTION:APPROVE"));
  const waitingDrafts = drafts?.filter((d) => d.can_approve).length;
  const { activeBusiness, activeBranch } = useBusinessStore();

  const filteredSidebar = sidebarItems
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        const hasRole = !item.requiredRole || is(item.requiredRole);
        const hasPerm =
          !item.requiredPermission || can(item.requiredPermission);
        const hasRouteAccess = canAccessRoute(item.href);
        return hasRole && hasPerm && hasRouteAccess;
      }),
    }))
    .filter((group) => group.items.length > 0);

  const userInitials =
    `${user?.firstName?.[0] || ""}${user?.lastName?.[0] || ""}` || "U";
  const userRole = user?.roles?.[0] || "Member";
  const expanded = !sidebarCollapsed || mobileMenuOpen;

  return (
    <>

      {/* Mobile backdrop */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden"
          />
        )}
      </AnimatePresence>

      <motion.aside
        initial={false}
        animate={{
          width: expanded ? 260 : 68,
        }}
        transition={{ duration: 0.28, ease: "circOut" }}
        style={{ fontFamily: "'DM Sans', sans-serif" }}
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex h-full flex-col overflow-hidden transition-transform lg:translate-x-0",
          "bg-sidebar border-r border-sidebar-border",
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
          "lg:relative",
          !mobileMenuOpen && "pointer-events-none lg:pointer-events-auto",
        )}
      >
        {/* Subtle dot grid bg */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.03] dark:opacity-[0.05]"
          style={{
            backgroundImage:
              "linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg, currentColor 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        />

        {/* Bottom glow */}
        <div
          className="pointer-events-none absolute -bottom-20 -left-20 w-64 h-64 rounded-full opacity-20 dark:opacity-10"
          style={{
            background:
              "radial-gradient(circle, hsl(var(--primary)) 0%, transparent 70%)",
          }}
        />

        {/* ── Brand ── */}
        <div className="relative z-10 flex items-center justify-between border-b border-sidebar-border px-4 h-[60px] shrink-0">
          {expanded ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
            >
              <Link
                href={ROUTES.DASHBOARD.HOME}
                className="flex items-center gap-2.5"
                onClick={() => setMobileMenuOpen(false)}
              >
                <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center shadow-lg shadow-primary/30 flex-shrink-0">
                  <Layers className="w-4 h-4 text-primary-foreground" />
                </div>
                <span
                  className="text-sidebar-foreground text-[18px] tracking-tight"
                  style={{ fontFamily: "'DM Serif Display', serif" }}
                >
                  Peek<span className="text-primary/80">ERP</span>
                </span>
              </Link>
            </motion.div>
          ) : (
            <div className="mx-auto w-8 h-8 bg-primary rounded-lg flex items-center justify-center shadow-lg shadow-primary/30">
              <Layers className="w-4 h-4 text-primary-foreground" />
            </div>
          )}
        </div>

        {/* Collapse toggle — desktop only */}
        <button
          onClick={toggleSidebar}
          className="absolute right-[-11px] top-[72px] z-20 hidden lg:flex h-[22px] w-[22px] items-center justify-center rounded-full bg-sidebar border border-sidebar-border shadow-md hover:bg-muted transition-colors"
        >
          <motion.div
            animate={{ rotate: sidebarCollapsed ? 180 : 0 }}
            transition={{ duration: 0.25 }}
          >
            <ChevronLeft className="w-3 h-3 text-muted-foreground" />
          </motion.div>
        </button>

        {/* ── Active context card ── */}
        <AnimatePresence>
          {expanded && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="relative z-10 border-b border-sidebar-border px-3 py-3 shrink-0"
            >
              <div className="rounded-xl border border-sidebar-border bg-muted/40 px-3 py-2.5">
                <p className="text-[9px] font-medium uppercase tracking-[0.22em] text-muted-foreground/60 mb-2">
                  Active Context
                </p>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                    <span className="text-[13px] text-sidebar-foreground truncate font-medium">
                      {activeBusiness?.name ?? "Select a business"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <GitBranch className="w-3.5 h-3.5 text-secondary flex-shrink-0" />
                    <span className="text-[12px] text-muted-foreground truncate">
                      {activeBranch?.name ?? "Select a branch"}
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Navigation ── */}
        <div className="relative z-10 flex-1 overflow-y-auto px-2.5 py-4 space-y-5 scrollbar-hide">
          {isLoadingPermissions ? (
            <div className="space-y-2 px-1">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="h-9 rounded-lg bg-muted/40 animate-pulse" />
              ))}
            </div>
          ) : (
          filteredSidebar.map((group) => (
            <div key={group.group}>
              <AnimatePresence>
                {expanded && (
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="px-2 text-[9px] font-medium uppercase tracking-[0.22em] text-muted-foreground/50 mb-1.5"
                  >
                    {group.group}
                  </motion.p>
                )}
              </AnimatePresence>

              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const isActive = item.exact
                    ? pathname === item.href
                    : pathname === item.href ||
                      (item.href !== ROUTES.DASHBOARD.HOME &&
                        pathname.startsWith(item.href));
                  const badge =
                    item.href === ROUTES.NOTIFICATIONS
                      ? unreadCount
                      : item.href === ROUTES.DASHBOARD.INTELLIGENCE
                        ? waitingDrafts
                        : undefined;

                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      title={!expanded ? item.name : undefined}
                      className={cn(
                        "group relative flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-all duration-150",
                        !expanded && "justify-center px-0",
                        isActive
                          ? "bg-primary/5 text-primary border-r-2 border-primary rounded-r-none"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <item.icon
                        className={cn(
                          "w-4 h-4 flex-shrink-0 transition-colors",
                          isActive
                            ? "text-primary"
                            : "text-muted-foreground group-hover:text-foreground",
                        )}
                      />

                      <AnimatePresence>
                        {expanded && (
                          <motion.span
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.12 }}
                            className="flex-1 truncate"
                          >
                            {item.name}
                          </motion.span>
                        )}
                      </AnimatePresence>

                      {/* Badge */}
                      {badge !== undefined && badge > 0 && (
                        <span
                          className={cn(
                            "flex-shrink-0 min-w-[18px] h-[18px] rounded-full flex items-center justify-center text-[9px] font-bold",
                            isActive
                              ? "bg-primary/20 text-primary border border-primary/20"
                              : "bg-primary text-primary-foreground",
                            !expanded && "absolute -top-0.5 -right-0.5",
                          )}
                        >
                          {badge > 99 ? "99+" : badge}
                        </span>
                      )}

                      {/* Active indicator bar — redundant if using border-r-2 on the parent, but can use for collapsed */}
                      {!expanded && isActive && (
                        <div className="absolute right-0 top-1/4 bottom-1/4 w-1 bg-primary rounded-l-full" />
                      )}

                      {/* Active chevron */}
                      {expanded && isActive && (
                        <ChevronRight className="w-3 h-3 text-primary/60 flex-shrink-0" />
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))) }
        </div>

        {/* ── User footer ── */}
        <div className="relative z-10 border-t border-sidebar-border p-2.5 shrink-0 space-y-1">
          <AnimatePresence>
            {expanded && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="flex items-center gap-3 rounded-xl bg-muted/40 border border-sidebar-border px-2.5 py-2.5 mb-1"
              >
                <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
                  <span className="text-[11px] font-semibold text-primary">
                    {userInitials}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-medium text-sidebar-foreground truncate">
                    {user?.firstName} {user?.lastName}
                  </p>
                  <p className="text-[9px] uppercase tracking-[0.2em] text-primary/70 truncate">
                    {userRole}
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

        {/* POS Quick Launch — shown only for sales-capable roles */}
          {can('sales:sales:create') && canAccessRoute(ROUTES.BUSINESS.SALES) && (
            <Link
              href={ROUTES.BUSINESS.SALES}
              onClick={() => setMobileMenuOpen(false)}
              title={!expanded ? 'Quick POS' : undefined}
              className={cn(
                'group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-[13px] font-medium mb-0.5',
                'bg-primary/8 text-primary border border-primary/15 hover:bg-primary/15 transition-all duration-150',
                !expanded && 'justify-center',
              )}
            >
              <Zap className="w-4 h-4 flex-shrink-0 group-hover:scale-110 transition-transform" />
              <AnimatePresence>
                {expanded && (
                  <motion.span
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.12 }}
                    className="flex-1"
                  >
                    Quick POS
                  </motion.span>
                )}
              </AnimatePresence>
            </Link>
          )}

          <button
            onClick={() => {
              logout();
              setMobileMenuOpen(false);
            }}
            title={!expanded ? "Logout" : undefined}
            className={cn(
              "group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-[13px] font-medium",
              "text-destructive/70 hover:bg-destructive/10 hover:text-destructive transition-all duration-150",
              !expanded && "justify-center",
            )}
          >
            <LogOut className="w-4 h-4 flex-shrink-0 group-hover:translate-x-0.5 transition-transform" />
            <AnimatePresence>
              {expanded && (
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.12 }}
                >
                  Logout
                </motion.span>
              )}
            </AnimatePresence>
          </button>
        </div>
      </motion.aside>
    </>
  );
}
