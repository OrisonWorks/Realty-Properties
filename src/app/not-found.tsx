import Link from "next/link";
import { Logo } from "@/components/Logo";

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center bg-canvas p-6 text-center">
      <div>
        <Logo />
        <h1 className="mt-8 text-3xl font-bold text-brand">Page not found</h1>
        <p className="mt-2 text-sm text-muted">The page you are looking for doesn&apos;t exist or you don&apos;t have access to it.</p>
        <Link href="/" className="btn-primary mt-6">Back to dashboard</Link>
      </div>
    </div>
  );
}
