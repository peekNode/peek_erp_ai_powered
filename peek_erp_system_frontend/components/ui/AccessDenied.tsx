'use client';

import { motion } from 'framer-motion';
import { ShieldX, ArrowLeft, Home } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/hooks/useAuth';
import { ROUTES } from '@/constants/routes';

interface AccessDeniedProps {
  requiredRoles?: string[];
}

export function AccessDenied({ requiredRoles = [] }: AccessDeniedProps) {
  const { user } = useAuth();
  const currentRole = user?.roles?.[0] ?? 'Unknown';

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-6">
      <motion.div
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.35, ease: 'circOut' }}
        className="space-y-6 max-w-md"
      >
        {/* Icon */}
        <div className="relative mx-auto w-24 h-24">
          <div className="absolute inset-0 rounded-3xl bg-destructive/10 blur-2xl scale-125 animate-pulse" />
          <div className="relative w-24 h-24 rounded-3xl bg-destructive/10 border border-destructive/20 flex items-center justify-center">
            <ShieldX className="w-10 h-10 text-destructive/70" />
          </div>
        </div>

        {/* Heading */}
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-destructive/60 mb-2">
            403 — Access Denied
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-foreground mb-3">
            You can't access this page
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Your current role{' '}
            <span className="inline-flex items-center rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-semibold text-foreground uppercase tracking-wider">
              {currentRole}
            </span>{' '}
            does not have permission to view this resource.
            {requiredRoles.length > 0 && (
              <>
                {' '}Required:{' '}
                {requiredRoles.map((r) => (
                  <span key={r} className="inline-flex items-center rounded-full bg-primary/10 border border-primary/20 text-primary px-2 py-0.5 text-[11px] font-bold mx-0.5 uppercase tracking-wider">
                    {r}
                  </span>
                ))}
              </>
            )}
          </p>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-center gap-3">
          <button
            onClick={() => window.history.back()}
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-muted/60 px-4 py-2.5 text-sm font-medium text-foreground hover:bg-muted transition-all"
          >
            <ArrowLeft className="w-4 h-4" />
            Go Back
          </button>
          <Link
            href={ROUTES.DASHBOARD.HOME}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-all shadow-lg shadow-primary/20"
          >
            <Home className="w-4 h-4" />
            Dashboard
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
