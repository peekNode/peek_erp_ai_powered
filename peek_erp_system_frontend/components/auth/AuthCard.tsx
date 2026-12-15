import Link from 'next/link';
import { Layers } from 'lucide-react';

export const authInput =
  'mt-1.5 h-11 w-full rounded-[10px] border border-[#e2e1de] bg-white px-4 text-sm text-[#0d0d0f] outline-none focus:border-indigo-500 focus:ring-[3px] focus:ring-indigo-500/10';
export const authButton =
  'flex h-[46px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#0d0d0f] text-sm font-medium text-white hover:bg-[#1e1e22] disabled:opacity-60';

/** Frame of the password pages, in the style of the login page. */
export function AuthCard({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <main className="light flex min-h-screen items-center justify-center bg-[#0d0d0f] p-4" style={{ fontFamily: "'DM Sans', sans-serif" }}>
      <div className="w-full max-w-md rounded-2xl bg-[#f5f4f1] px-6 py-10 text-[#0d0d0f] shadow-2xl sm:px-10">
        <div className="mb-8 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500"><Layers className="h-[18px] w-[18px] text-white" /></span>
          <span className="text-xl tracking-tight" style={{ fontFamily: "'DM Serif Display', serif" }}>Peek<span className="text-indigo-500">ERP</span></span>
        </div>
        <h1 className="text-[28px] leading-tight" style={{ fontFamily: "'DM Serif Display', serif" }}>{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-[#5f5e5c]" role="status">{text}</p>
        {children && <div className="mt-7">{children}</div>}
        <Link href="/login" className="mt-6 block text-center text-sm font-medium text-indigo-600 hover:underline">Back to login</Link>
      </div>
    </main>
  );
}

export const errorText = (err: unknown) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Something went wrong. Please try again.';
