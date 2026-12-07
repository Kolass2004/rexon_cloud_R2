import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/ResetPasswordForm";

export default function ResetPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 p-4">
      <Suspense
        fallback={
          <div className="w-full max-w-sm h-72 rounded-2xl border border-zinc-800 bg-zinc-900/50 animate-pulse" />
        }
      >
        <ResetPasswordForm />
      </Suspense>
    </main>
  );
}

