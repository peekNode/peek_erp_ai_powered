"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  Check,
  Palette,
  Moon,
  Sun,
  Sparkles,
  Feather,
  Shield,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { cn } from "@/utils/cn";

const THEME_OPTIONS = [
  {
    name: "Light",
    value: "light",
    description: "Bright and clean",
    icon: Sun,
    swatch: "bg-zinc-100 border-zinc-200",
  },
  {
    name: "Dark",
    value: "dark",
    description: "Low-light mode",
    icon: Moon,
    swatch: "bg-zinc-900 border-zinc-800",
  },
  {
    name: "Retail",
    value: "retail",
    description: "Vibrant shop view",
    icon: Sparkles,
    swatch: "bg-orange-500 border-orange-600",
  },
  {
    name: "Soft",
    value: "soft",
    description: "Low-contrast usage",
    icon: Feather,
    swatch: "bg-slate-200 border-slate-300",
  },
  {
    name: "Contrast",
    value: "contrast",
    description: "Accessibility-first",
    icon: Shield,
    swatch: "bg-zinc-950 border-yellow-400",
  },
] as const;

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  // Prevent hydration mismatch by ensuring it only renders after mount
  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return (
      <div className="h-8 w-8 animate-pulse rounded-md bg-muted/50 sm:w-24" />
    );
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          aria-label="Change theme"
          className="group flex h-8 items-center gap-2 rounded-md border border-transparent bg-transparent px-2 text-sm font-medium transition-all hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary/20"
        >
          <Palette className="h-4 w-4 text-muted-foreground transition-colors group-hover:text-foreground" />
          <span className="hidden text-muted-foreground transition-colors group-hover:text-foreground sm:inline-block">
            Theme
          </span>
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          sideOffset={8}
          align="end"
          className={cn(
            // Enterprise Crisp Styling (Solid background, tight borders, clean shadows)
            "z-50 min-w-[260px] overflow-hidden rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg",
            // Snappy Tailwind Animations directly hooked into Radix UI state attributes
            "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2",
          )}
        >
          {/* Menu Header */}
          <div className="px-2 pb-1.5 pt-2">
            <p className="text-xs font-semibold text-foreground">
              Theme Preference
            </p>
          </div>

          <DropdownMenu.Separator className="-mx-1 my-1 h-px bg-border/50" />

          {/* Radix Radio Group for Accessibility and Semantic HTML */}
          <DropdownMenu.RadioGroup value={theme} onValueChange={setTheme}>
            {THEME_OPTIONS.map((option) => {
              const Icon = option.icon;

              return (
                <DropdownMenu.RadioItem
                  key={option.value}
                  value={option.value}
                  className={cn(
                    "relative flex cursor-pointer select-none items-center gap-3 rounded-md px-2 py-2 text-sm outline-none transition-all",
                    "focus:bg-muted data-[state=checked]:bg-primary/5 data-[state=checked]:text-primary data-[state=checked]:border-l-2 data-[state=checked]:border-primary data-[state=checked]:rounded-l-none",
                  )}
                >
                  {/* Subtle, refined swatch indicator */}
                  <div
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-md border shadow-sm transition-transform",
                      option.swatch,
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 text-foreground/70 mix-blend-luminosity" />
                  </div>

                  <div className="flex flex-1 flex-col gap-0.5">
                    <span className="font-medium leading-none text-foreground">
                      {option.name}
                    </span>
                    <span className="text-xs text-muted-foreground line-clamp-1">
                      {option.description}
                    </span>
                  </div>

                  {/* Built-in Radix ItemIndicator handles the checkmark automatically */}
                  <DropdownMenu.ItemIndicator className="absolute right-2 flex h-full items-center justify-center">
                    <Check className="h-4 w-4 text-primary" />
                  </DropdownMenu.ItemIndicator>
                </DropdownMenu.RadioItem>
              );
            })}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
