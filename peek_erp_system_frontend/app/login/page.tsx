"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Loader2, Mail, Lock, Eye, EyeOff, Layers } from "lucide-react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/hooks/useAuth";
import { ROUTES } from "@/constants/routes";

const loginSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  rememberMe: z.boolean().optional(),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
      rememberMe: false,
    },
  });

  const onSubmit = async (data: LoginFormValues) => {
    setIsLoading(true);
    try {
      await login({
        email: data.email,
        password: data.password,
      });
    } catch {
      // useAuth has already shown the reason
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      {/* Google Fonts */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Sans:wght@300;400;500&display=swap');
      `}</style>

      <div
        style={{ fontFamily: "'DM Sans', sans-serif" }}
        className="min-h-screen flex items-center justify-center bg-[#0d0d0f] p-4"
      >
        <div className="w-full max-w-4xl flex rounded-2xl overflow-hidden shadow-2xl">
          {/* ── Left Panel ── */}
          <div className="hidden md:flex flex-col justify-between flex-none w-[42%] bg-[#0d0d0f] p-12 relative overflow-hidden border-r border-white/[0.07]">
            {/* Dot grid */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundImage:
                  "linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)",
                backgroundSize: "32px 32px",
              }}
            />

            {/* Bottom-left glow */}
            <div
              className="absolute -bottom-16 -left-16 w-72 h-72 rounded-full pointer-events-none"
              style={{
                background:
                  "radial-gradient(circle, rgba(99,102,241,0.18) 0%, transparent 70%)",
              }}
            />

            {/* Brand mark */}
            <div className="relative z-10">
              <div className="flex items-center gap-2.5 mb-8">
                <div className="w-9 h-9 bg-indigo-500 rounded-lg flex items-center justify-center shadow-lg shadow-indigo-500/30">
                  <Layers className="w-[18px] h-[18px] text-white" />
                </div>
                <span
                  className="text-white text-xl tracking-tight"
                  style={{ fontFamily: "'DM Serif Display', serif" }}
                >
                  Peek<span className="text-indigo-300">ERP</span>
                </span>
              </div>

              <p
                className="text-white/90 text-3xl leading-snug"
                style={{
                  fontFamily: "'DM Serif Display', serif",
                  fontStyle: "italic",
                }}
              >
                Enterprise control,
                <br />
                <span
                  className="text-indigo-300 not-italic"
                  style={{ fontStyle: "normal" }}
                >
                  beautifully
                </span>{" "}
                simplified.
              </p>
            </div>

            {/* Stats */}
            <div className="relative z-10 flex gap-6">
              {[
                { num: "12+", label: "Businesses" },
                { num: "99.9%", label: "Uptime" },
                { num: "SOC 2", label: "Certified" },
              ].map(({ num, label }) => (
                <div key={label} className="flex flex-col gap-0.5">
                  <span className="text-white text-xl font-medium">{num}</span>
                  <span className="text-white/40 text-[11px] uppercase tracking-wider">
                    {label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* ── Right Panel ── */}
          <div className="flex-1 bg-[#f5f4f1] px-10 py-12 flex flex-col justify-center">
            {/* Mobile brand */}
            <div className="flex md:hidden items-center gap-2 mb-8">
              <div className="w-8 h-8 bg-indigo-500 rounded-lg flex items-center justify-center">
                <Layers className="w-4 h-4 text-white" />
              </div>
              <span
                className="text-[#0d0d0f] text-lg tracking-tight"
                style={{ fontFamily: "'DM Serif Display', serif" }}
              >
                Peek<span className="text-indigo-500">ERP</span>
              </span>
            </div>

            {/* Header */}
            <div className="mb-9">
              <h2
                className="text-[#0d0d0f] text-[28px] mb-1.5"
                style={{ fontFamily: "'DM Serif Display', serif" }}
              >
                Welcome back
              </h2>
              <p className="text-[#71706e] text-sm">
                Sign in to your workspace to continue
              </p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              {/* Email */}
              <div>
                <label
                  htmlFor="email"
                  className="block text-[11px] font-medium uppercase tracking-[0.6px] text-[#71706e] mb-1.5"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-[15px] h-[15px] text-[#aaa] stroke-[1.8]" />
                  <input
                    id="email"
                    type="email"
                    placeholder="you@company.com"
                    autoComplete="email"
                    className="w-full h-11 bg-white border border-[#e2e1de] rounded-[10px] pl-9 pr-4 text-sm text-[#0d0d0f] placeholder-[#bbb] outline-none transition-all focus:border-indigo-500 focus:ring-[3px] focus:ring-indigo-500/10"
                    {...register("email")}
                  />
                </div>
                {errors.email && (
                  <p className="text-[11px] text-red-600 mt-1.5">
                    {errors.email.message}
                  </p>
                )}
              </div>

              {/* Password */}
              <div>
                <label
                  htmlFor="password"
                  className="block text-[11px] font-medium uppercase tracking-[0.6px] text-[#71706e] mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-[15px] h-[15px] text-[#aaa] stroke-[1.8]" />
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className="w-full h-11 bg-white border border-[#e2e1de] rounded-[10px] pl-9 pr-10 text-sm text-[#0d0d0f] placeholder-[#bbb] outline-none transition-all focus:border-indigo-500 focus:ring-[3px] focus:ring-indigo-500/10"
                    {...register("password")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#aaa] hover:text-[#555] transition-colors"
                  >
                    {showPassword ? (
                      <EyeOff className="w-[15px] h-[15px] stroke-[1.8]" />
                    ) : (
                      <Eye className="w-[15px] h-[15px] stroke-[1.8]" />
                    )}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-[11px] text-red-600 mt-1.5">
                    {errors.password.message}
                  </p>
                )}
              </div>

              {/* Remember me + Forgot */}
              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="w-3.5 h-3.5 rounded accent-indigo-500"
                    {...register("rememberMe")}
                  />
                  <span className="text-sm text-[#71706e]">
                    Remember me for 30 days
                  </span>
                </label>
                <a
                  href="#"
                  className="text-sm text-indigo-500 font-medium hover:underline"
                >
                  Forgot password?
                </a>
              </div>

              {/* Submit */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-[46px] bg-[#0d0d0f] hover:bg-[#1e1e22] text-white rounded-[10px] text-sm font-medium tracking-[0.3px] flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none"
                style={isLoading ? { background: "#6366f1" } : {}}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  "Sign in to dashboard"
                )}
              </button>

              {/* Divider */}
              <div className="flex items-center gap-3 text-[#ccc] text-xs">
                <span className="flex-1 h-px bg-[#e2e1de]" />
                or
                <span className="flex-1 h-px bg-[#e2e1de]" />
              </div>

              {/* SSO */}
              <button
                type="button"
                className="w-full h-10 bg-white border border-[#e2e1de] hover:border-[#bbb] rounded-[10px] text-sm text-[#444] flex items-center justify-center gap-2 transition-colors"
              >
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 8v4l3 3" />
                </svg>
                Continue with SSO
              </button>
            </form>

            {/* Footer */}
            <p className="mt-6 text-center text-xs text-[#999]">
              No account?{" "}
              {/* Plain link: the middleware decides what the main address shows */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a
                href="/#application"
                className="text-indigo-500 font-medium hover:underline"
              >
                Request the application
              </a>
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
