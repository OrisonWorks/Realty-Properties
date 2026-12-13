import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Check, Lock, LinkIcon } from "lucide-react";
import { AuthShell } from "@/components/AuthShell";
import { SubmitButton } from "@/components/SubmitButton";
import { resetPasswordWithTokenAction } from "@/lib/actions/auth";
import { findValidResetToken } from "@/lib/password-reset";

// The token is in the URL: never send it to other sites in the Referer header.
export const metadata: Metadata = { title: "Reset Password", referrer: "no-referrer" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const rec = await findValidResetToken(token);

  if (!rec) {
    return (
      <AuthShell title="Link Expired" subtitle="This reset link can't be used">
        <div className="flex flex-col items-center gap-3 text-center text-sm">
          <LinkIcon className="h-10 w-10 text-accent" />
          <p>The password reset link is invalid, has already been used, or has expired (links last 1 hour).</p>
        </div>
        <Link href="/forgot-password" className="btn-primary mt-4 w-full py-2.5">Request a New Link</Link>
        <Link href="/login" className="mt-4 flex items-center justify-center gap-1.5 text-sm font-semibold text-brand hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to sign in
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a New Password" subtitle={`For ${rec.user.email}`}>
      <form action={resetPasswordWithTokenAction} className="space-y-3">
        <input type="hidden" name="token" value={token} />
        {/* lets password managers save the new password against the right account */}
        <input type="email" name="username" autoComplete="username" value={rec.user.email} readOnly hidden />
        <div className="relative">
          <Lock className="absolute top-2.5 left-3 h-4 w-4 text-brand" />
          <input name="password" type="password" autoComplete="new-password" minLength={8} required autoFocus placeholder="New password (at least 8 characters)" className="input pl-9" />
        </div>
        <div className="relative">
          <Lock className="absolute top-2.5 left-3 h-4 w-4 text-brand" />
          <input name="confirm" type="password" autoComplete="new-password" minLength={8} required placeholder="Confirm new password" className="input pl-9" />
        </div>
        <SubmitButton className="btn-primary w-full py-2.5">
          Set New Password <Check className="h-4 w-4" />
        </SubmitButton>
      </form>
    </AuthShell>
  );
}
