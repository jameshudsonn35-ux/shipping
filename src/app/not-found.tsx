import Link from "next/link";
import { Logo } from "@/components/ui";

export default function NotFound() {
  return (
    <main id="main" className="wrap flex min-h-dvh flex-col py-8">
      <Link href="/" aria-label="Portolan home"><Logo /></Link>
      <div className="flex flex-1 flex-col justify-center py-16">
        <h1 className="max-w-2xl text-5xl leading-[1.02] font-bold sm:text-7xl">This page is off the map.</h1>
        <p className="mt-5 max-w-md text-lg text-muted-deep">It may have moved, or you may not have access to it.</p>
        <div className="mt-8 flex flex-wrap gap-3"><Link href="/" className="btn btn-ink">Go to the homepage</Link><Link href="/track" className="btn btn-line">Track a shipment</Link></div>
      </div>
    </main>
  );
}
