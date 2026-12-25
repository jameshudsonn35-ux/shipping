import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/ui";
import { LanguageSwitcher } from "@/components/language-switcher";

export const metadata: Metadata = { robots: { index: false } };

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1fr]">
      <div className="flex flex-col px-5 py-6 sm:px-10 lg:px-16">
        <div className="flex items-center justify-between">
          <Link href="/" aria-label="Portolan home" className="self-start"><Logo /></Link>
          <LanguageSwitcher />
        </div>
        <main id="main" className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center py-10">{children}</main>
        <p className="text-sm text-muted-deep"><Link href="/policies/privacy" className="hover:text-ink">Privacy</Link> <span aria-hidden="true" className="px-2">·</span> <Link href="/contact" className="hover:text-ink">Get help</Link></p>
      </div>
      <div className="relative hidden lg:block"><Image src="/images/login.jpg" alt="" fill priority sizes="50vw" className="object-cover object-[75%_50%]" /></div>
    </div>
  );
}
