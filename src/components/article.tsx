import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { db } from "@/db";
import { articles } from "@/db/schema";
import { LocalizedContent, LocalizedText } from "./localized-text";
import { RichText } from "./ui";

type Props = { params: Promise<{ slug: string }> };
const load = async (slug: string, type: string) => (await db.select().from(articles).where(and(eq(articles.slug, slug), eq(articles.type, type), eq(articles.published, true))))[0];

export const articleMetadata = (type: string) => async ({ params }: Props): Promise<Metadata> => {
  const row = await load((await params).slug, type);
  return row ? { title: row.title, description: row.summary } : {};
};

export async function Article({ params, type, back }: Props & { type: string; back: { href: string; label: string } }) {
  const row = await load((await params).slug, type);
  if (!row) notFound();
  return (
    <LocalizedContent><article className="wrap max-w-3xl pt-12 pb-20 sm:pt-16">
      <Link href={back.href} className="inline-flex items-center gap-1.5 text-muted-deep hover:text-ink"><ArrowLeft className="size-4" aria-hidden="true" />{back.label}</Link>
      <h1 className="mt-5 text-4xl leading-[1.05] font-bold sm:text-5xl">{row.title}</h1>
      <p className="mt-4 mb-10 text-xl text-muted-deep">{row.summary}</p>
      <RichText body={row.body} />
      <p className="mt-12 border-t border-ink/20 pt-6"><LocalizedText text="Need a person?" /> <Link href="/contact" className="link"><LocalizedText text="Contact support" /></Link></p>
    </article></LocalizedContent>
  );
}
