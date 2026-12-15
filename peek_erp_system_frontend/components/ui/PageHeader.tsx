import { ChevronRight, Home } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/utils/cn';

interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface PageHeaderProps {
  title: string;
  description?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  description,
  breadcrumbs = [],
  actions,
  className,
}: PageHeaderProps) {
  return (
    <div className={cn('flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between mb-8', className)}>
      <div className="space-y-2.5">
        {/* Breadcrumbs */}
        {breadcrumbs.length > 0 && (
          <nav className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground/60">
            <Link href="/" className="hover:text-primary transition-colors flex items-center">
              <Home className="w-3 h-3" />
            </Link>
            {breadcrumbs.map((item, index) => (
              <div key={item.label} className="flex items-center gap-1.5">
                <ChevronRight className="w-2.5 h-2.5 opacity-50" />
                {item.href ? (
                  <Link href={item.href} className="hover:text-primary transition-colors uppercase">
                    {item.label}
                  </Link>
                ) : (
                  <span className={cn(index === breadcrumbs.length - 1 && 'text-primary/80')}>{item.label}</span>
                )}
              </div>
            ))}
          </nav>
        )}

        <div className="space-y-1">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight font-display text-foreground">
            {title}
          </h1>
          {description && (
            <p className="text-sm text-muted-foreground/80 max-w-2xl font-medium leading-relaxed">
              {description}
            </p>
          )}
        </div>
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-3 sm:justify-end shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}
