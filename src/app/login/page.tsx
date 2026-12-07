import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";

async function LoginGate() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/dashboard");
  }
  return <LoginForm />;
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 p-4">
      <Suspense
        fallback={
          <div className="w-full max-w-sm h-80 rounded-2xl border border-zinc-800 bg-zinc-900/50 animate-pulse" />
        }
      >
        <LoginGate />
      </Suspense>
    </main>
  );
}

