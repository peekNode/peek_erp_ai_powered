import * as React from "react";
import { cn } from "@/utils/cn";

interface PageContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  isFullWidth?: boolean;
}

export function PageContainer({
  children,
  className,
  isFullWidth = false,
  ...props
}: PageContainerProps) {
  return (
    <div
      className={cn(
        "w-full min-h-screen animate-fade-in",
        isFullWidth ? "px-4" : "page-container",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

interface PageSectionProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}

export function PageSection({
  children,
  className,
  ...props
}: PageSectionProps) {
  return (
    <section
      className={cn("section-spacing animate-slide-up", className)}
      {...props}
    >
      {children}
    </section>
  );
}
