"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Legacy /system/settings route was a non-functional UI mock.
 * All real settings (definitions, business/branch/user values, RBAC) live under /settings.
 */
export default function SystemSettingsRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/settings");
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-muted-foreground text-sm">
      Redirecting to settings…
    </div>
  );
}
