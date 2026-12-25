import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { articles } from "@/db/schema";
import { Empty, PageHero } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { LocalizedContent } from "@/components/localized-text";

export const metadata: Metadata = { title: "Journal", description: "Plain explanations of how international shipping works." };

export default async function JournalPage() {
  const rows = await db.select().from(articles).where(and(eq(articles.published, true), eq(articles.type, "journal"))).orderBy(desc(articles.createdAt));
  return (
    <LocalizedContent><>
      <PageHero title="Journal" intro="Plain explanations of how international shipping works." />
      <section className="wrap pb-20">
        {rows.length ? <ul className="border-t border-ink/20">{rows.map((row) => <li key={row.id} className="border-b border-ink/20"><Link href={`/journal/${row.slug}`} className="group grid gap-2 py-8 sm:grid-cols-[180px_1fr]"><span className="text-muted-deep">{formatDate(row.createdAt)}</span><span><span className="font-display text-2xl font-bold decoration-burnt decoration-2 underline-offset-8 group-hover:underline">{row.title}</span><span className="mt-2 block text-muted-deep">{row.summary}</span></span></Link></li>)}</ul> : <Empty title="Nothing published yet" />}
      </section>
    </></LocalizedContent>
  );
}
