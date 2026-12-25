import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { pages } from "@/db/schema";
import { RichText } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { getCountries } from "@/lib/services/platform";
import { LocalizedContent, LocalizedText } from "@/components/localized-text";

type Props = { params: Promise<{ slug: string }> };
const load = async (slug: string) => (await db.select().from(pages).where(eq(pages.slug, slug)))[0];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await load((await params).slug);
  return page ? { title: page.title, description: page.summary } : {};
}

export default async function PolicyPage({ params }: Props) {
  const { slug } = await params;
  const page = await load(slug);
  if (!page) notFound();
  const all = await db.select({ slug: pages.slug, title: pages.title }).from(pages).orderBy(asc(pages.title));
  const notes = ["restricted-items", "customs"].includes(slug) ? (await getCountries()).filter((country) => country.destinationEnabled && country.customsNotes) : [];
  return (
    <LocalizedContent><div className="wrap grid gap-12 pt-12 pb-20 sm:pt-20 lg:grid-cols-[240px_1fr] lg:gap-20">
      <nav aria-label="Policies" className="order-2 lg:order-1">
        <ul className="space-y-1 border-t border-ink/20 pt-4 lg:sticky lg:top-24 lg:border-0 lg:pt-0">
          {all.map((item) => <li key={item.slug}><Link href={`/policies/${item.slug}`} aria-current={item.slug === slug ? "page" : undefined} className={`block border-l-2 py-1.5 pl-4 ${item.slug === slug ? "border-burnt font-semibold" : "border-transparent text-muted-deep hover:text-ink"}`}>{item.title}</Link></li>)}
        </ul>
      </nav>
      <article className="order-1 lg:order-2">
        <h1 className="text-4xl leading-[1.05] font-bold sm:text-6xl">{page.title}</h1>
        <p className="mt-4 max-w-2xl text-xl text-muted-deep">{page.summary}</p>
        <p className="mt-3 mb-10 text-sm text-muted-deep"><LocalizedText text="Last updated {{date}}" values={{ date: formatDate(page.updatedAt) }} /></p>
        <RichText body={page.body} />
        {notes.length > 0 && <section className="mt-12 max-w-[68ch]"><h2 className="text-2xl font-bold">Notes by country</h2><dl className="mt-4 border-t border-ink/20">{notes.map((country) => <div key={country.code} className="grid gap-1 border-b border-ink/20 py-4 sm:grid-cols-[180px_1fr]"><dt className="font-semibold">{country.name}</dt><dd className="text-muted-deep">{country.customsNotes}</dd></div>)}</dl></section>}
      </article>
    </div></LocalizedContent>
  );
}
