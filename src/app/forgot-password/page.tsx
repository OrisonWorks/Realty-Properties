import Link from "next/link";
import { ArrowLeft, Mail, MailCheck, Send } from "lucide-react";
import { AuthShell } from "@/components/AuthShell";
import { SubmitButton } from "@/components/SubmitButton";
import { requestPasswordResetAction } from "@/lib/actions/auth";

export const metadata = { title: "Forgot Password" };

const backToLogin = (
  <Link href="/login" className="mt-4 flex items-center justify-center gap-1.5 text-sm font-semibold text-brand hover:underline">
    <ArrowLeft className="h-4 w-4" /> Back to sign in
  </Link>
);

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const { sent } = await searchParams;

  if (sent) {
    return (
      <AuthShell title="Check Your Email" subtitle="Password reset requested">
        <div className="flex flex-col items-center gap-3 text-center text-sm">
          <MailCheck className="h-10 w-10 text-brand" />
          <p>If an account exists for that email address, we&apos;ve sent it a link to reset your password.</p>
          <p className="text-muted">The link works once and expires in 1 hour. If nothing arrives within a few minutes, check your spam folder or contact the office below.</p>
        </div>
        {backToLogin}
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Forgot Password?" subtitle="We'll email you a link to choose a new one">
      <form action={requestPasswordResetAction} className="space-y-3">
        <div className="relative">
          <Mail className="absolute top-2.5 left-3 h-4 w-4 text-brand" />
          <input name="email" type="email" autoComplete="username" required autoFocus placeholder="Email address you sign in with" className="input pl-9" />
        </div>
        <SubmitButton className="btn-primary w-full py-2.5">
          Send Reset Link <Send className="h-4 w-4" />
        </SubmitButton>
      </form>
      {backToLogin}
    </AuthShell>
  );
}
