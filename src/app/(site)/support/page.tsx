import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import { articles, faqs } from "@/db/schema";
import { PageHero } from "@/components/ui";
import { LocalizedContent, LocalizedText } from "@/components/localized-text";

export const metadata: Metadata = { title: "Help Center", description: "Guides for packing, tracking, paying charges and changing a delivery." };

export default async function SupportPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const query = ((await searchParams).q ?? "").trim().slice(0, 80);
  const pattern = `%${query.replace(/[%_\\]/g, "\\$&")}%`;
  const [rows, questions] = await Promise.all([
    db.select().from(articles).where(and(eq(articles.published, true), eq(articles.type, "help"), query ? or(ilike(articles.title, pattern), ilike(articles.body, pattern), ilike(articles.summary, pattern)) : undefined)).orderBy(asc(articles.category), asc(articles.title)),
    db.select().from(faqs).where(and(eq(faqs.published, true), query ? or(ilike(faqs.question, pattern), ilike(faqs.answer, pattern)) : eq(faqs.featured, true))).orderBy(asc(faqs.sortOrder)).limit(6),
  ]);
  const categories = [...new Set(rows.map((row) => row.category))];
  return (
    <LocalizedContent><>
      <PageHero title="How can we help?" intro="Search the guides, or open a ticket and a person will answer.">
        <form className="flex max-w-xl gap-2.5" role="search">
          <label className="sr-only" htmlFor="help-search">Search help</label>
          <input id="help-search" name="q" defaultValue={query} className="control min-h-[52px]" placeholder="Search guides and questions" />
          <button className="btn btn-ink min-h-[52px]">Search</button>
        </form>
      </PageHero>
      <section className="wrap grid gap-14 pb-20 lg:grid-cols-[1.6fr_1fr]">
        <div>
          {!rows.length && <p className="text-lg"><LocalizedText text="No guide matches “{{query}}”. Try another word, or" values={{ query }} /> <Link href="/contact" className="link"><LocalizedText text="contact us" /></Link>.</p>}
          {categories.map((category) => (
            <section key={category} className="mb-10">
              <h2 className="text-2xl font-bold">{category}</h2>
              <ul className="mt-3 border-t border-ink/20">{rows.filter((row) => row.category === category).map((row) => <li key={row.id} className="border-b border-ink/20"><Link href={`/support/${row.slug}`} className="group block py-5"><span className="font-display text-lg font-semibold decoration-burnt decoration-2 underline-offset-8 group-hover:underline">{row.title}</span><span className="mt-1 block text-muted-deep">{row.summary}</span></Link></li>)}</ul>
            </section>
          ))}
        </div>
        <aside className="space-y-8">
          <div className="rounded-card bg-ink p-6 text-cream"><h2 className="text-xl font-bold">Still stuck?</h2><p className="mt-2 text-cream/75">Customers can open a ticket linked to a shipment.</p><div className="mt-5 grid gap-2.5"><Link href="/dashboard/support" className="btn btn-accent">Open a ticket</Link><Link href="/contact" className="btn btn-cream">Contact without an account</Link></div></div>
          {questions.length > 0 && <div><h2 className="text-xl font-bold">Common questions</h2><ul className="mt-3 space-y-3">{questions.map((faq) => <li key={faq.id}><details><summary className="link">{faq.question}</summary><p className="mt-2 text-muted-deep">{faq.answer}</p></details></li>)}</ul></div>}
          <p><Link href="/journal" className="link">Read the journal</Link></p>
        </aside>
      </section>
    </></LocalizedContent>
  );
}
