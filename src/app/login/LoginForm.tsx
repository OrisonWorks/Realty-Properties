"use client";

import { useState } from "react";
import Link from "next/link";
import { User, Lock, Eye, EyeOff, ArrowRight, Home, Settings } from "lucide-react";
import { loginAction } from "@/lib/actions/auth";
import { SubmitButton } from "@/components/SubmitButton";

export function LoginForm({ next }: { next: string }) {
  const [show, setShow] = useState(false);
  const [mode, setMode] = useState<"tenant" | "manager" | null>(null);
  return (
    <form action={loginAction} className="space-y-3">
      <input type="hidden" name="next" value={next} />
      <div className="relative">
        <User className="absolute top-2.5 left-3 h-4 w-4 text-brand" />
        <input name="email" type="email" autoComplete="username" required placeholder="Username or Email Address" className="input pl-9" />
      </div>
      <div className="relative">
        <Lock className="absolute top-2.5 left-3 h-4 w-4 text-brand" />
        <input name="password" type={show ? "text" : "password"} autoComplete="current-password" required placeholder="Password" className="input pr-9 pl-9" />
        <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-2.5 right-3 text-muted" aria-label="Toggle password visibility">
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      <div className="-mt-1 text-right">
        <Link href="/forgot-password" className="text-xs font-semibold text-brand hover:underline">Forgot password?</Link>
      </div>
      <SubmitButton className="btn-primary w-full py-2.5">
        Login <ArrowRight className="h-4 w-4" />
      </SubmitButton>

      <div className="flex items-center gap-3 py-1 text-xs text-muted">
        <div className="h-px flex-1 bg-line" /> OR <div className="h-px flex-1 bg-line" />
      </div>

      <div className="grid grid-cols-2 divide-x divide-line rounded-lg bg-slate-50 ring-1 ring-line">
        {([
          ["tenant", Home, "Tenant Login", "Access your tenant portal"],
          ["manager", Settings, "Property Manager Login", "Manage properties and tenants"],
        ] as const).map(([k, Icon, title, sub]) => (
          <button
            key={k}
            type="button"
            onClick={() => setMode(k)}
            className={`flex flex-col items-center gap-1 px-2 py-3 text-center transition ${mode === k ? "bg-brand-light" : "hover:bg-surface"}`}
          >
            <Icon className="h-5 w-5 text-brand" />
            <span className="text-xs font-semibold text-brand">{title}</span>
            <span className="text-[10px] text-muted">{sub}</span>
          </button>
        ))}
      </div>
      {mode && (
        <p className="rounded-md bg-brand-light px-3 py-2 text-xs text-brand">
          {mode === "tenant"
            ? "Tenants: sign in with the email address registered on your lease. You'll be taken to your tenant portal."
            : "Property managers & administrators: sign in with your staff account. You'll be taken to the management dashboard."}{" "}
          The system detects your account type automatically.
        </p>
      )}
    </form>
  );
}
