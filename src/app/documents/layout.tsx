import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PrintButton } from "@/components/print-button";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "same-origin" };

export default function DocumentLayout({ children }: { children: ReactNode }) {
  return <main id="main" className="mx-auto max-w-[820px] px-4 py-8 print:p-0"><div className="mb-5 flex justify-end"><PrintButton className="btn btn-ink" /></div>{children}</main>;
}
