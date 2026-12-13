import { Suspense } from "react";
import { Phone, MapPin, HelpCircle } from "lucide-react";
import { Logo, Swoosh } from "@/components/Logo";
import { BuildingArt } from "@/components/ui";
import { Flash } from "@/components/Flash";
import { ThemeToggle } from "@/components/ThemeToggle";
import { getSettings } from "@/lib/settings";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Sign In" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const s = await getSettings();
  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <header className="relative border-b-4 py-3 [border-image:linear-gradient(90deg,#0b2a7a_0_60%,#c8102e_60%_100%)_1]">
        <ThemeToggle className="absolute top-1/2 right-3 -translate-y-1/2" />
        <div className="flex justify-center">
          <span className="hidden md:block"><Logo size="lg" /></span>
          <span className="md:hidden"><Logo /></span>
        </div>
      </header>

      <main className="relative flex flex-1 items-center justify-center overflow-hidden bg-gradient-to-b from-sky-200 via-sky-100 to-slate-200 dark:to-canvas px-4 py-10">
        <BuildingArt className="pointer-events-none absolute right-0 bottom-0 h-[85%] w-[55%] opacity-90" />
        <svg viewBox="0 0 300 200" className="pointer-events-none absolute bottom-0 left-0 hidden h-[70%] w-[35%] md:block" aria-hidden>
          <rect x="30" y="80" width="200" height="120" fill="var(--art-light)" />
          <rect x="20" y="70" width="220" height="12" fill="#334155" />
          <rect x="60" y="100" width="40" height="40" fill="#64748b" opacity=".6" />
          <rect x="140" y="100" width="60" height="40" fill="#64748b" opacity=".6" />
          <rect x="110" y="150" width="30" height="50" fill="#475569" />
          <ellipse cx="20" cy="190" rx="40" ry="18" fill="#4d7c0f" />
          <ellipse cx="250" cy="192" rx="50" ry="16" fill="#4d7c0f" />
        </svg>

        <div className="relative w-full max-w-md rounded-2xl bg-surface/95 p-7 shadow-2xl ring-1 ring-black/5 backdrop-blur">
          <h1 className="text-center text-2xl font-bold text-brand">Welcome Back</h1>
          <p className="text-center text-sm text-muted">Sign in to access your account</p>
          <div className="mx-auto mt-3 mb-5 h-0.5 w-40 bg-gradient-to-r from-brand via-brand to-accent" />
          <Suspense>
            <Flash />
          </Suspense>
          <LoginForm next={next ?? ""} />
          <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-muted">
            <HelpCircle className="h-4 w-4 text-brand" />
            Need help? Contact us on {s.companyPhone1} or {s.companyEmail}
          </p>
        </div>
      </main>

      <footer className="relative overflow-hidden bg-brand dark:bg-[#0f1d45] px-4 py-3 text-xs text-white">
        <div className="relative z-10 flex flex-wrap items-center gap-x-6 gap-y-1">
          <span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" /> {s.companyPhone1} | {s.companyPhone2}</span>
          <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" /> {s.companyAddress}</span>
          <span>{s.zieaNo}</span>
        </div>
        <Swoosh className="absolute -right-4 -bottom-2 h-14 w-64 -scale-x-100" />
      </footer>
    </div>
  );
}
