import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LogoMark } from "@/components/icons";
import { LoginForm } from "@/components/admin/LoginForm";

export const metadata: Metadata = { title: "Admin sign in", robots: { index: false } };

export default function AdminLoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="card w-full max-w-sm p-6">
        <div className="mb-5 flex items-center gap-2.5">
          <LogoMark />
          <div>
            <h1 className="font-semibold tracking-tight">Admin sign in</h1>
            <p className="text-sm text-stone-500">For the UBS Technology Committee</p>
          </div>
        </div>
        <Suspense fallback={<div className="h-32" />}>
          <LoginForm />
        </Suspense>
        <Link href="/" className="link mt-5 inline-block text-sm">
          Back to the site
        </Link>
      </div>
    </main>
  );
}
