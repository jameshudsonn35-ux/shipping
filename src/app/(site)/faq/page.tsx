import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { faqs } from "@/db/schema";
import { FaqBrowser } from "@/components/faq-browser";
import { PageHero } from "@/components/ui";
import { LocalizedContent } from "@/components/localized-text";

export const metadata: Metadata = { title: "Frequently asked questions", description: "Answers about international shipping, prices, customs, restricted items, tracking and payments." };

export default async function FaqPage() {
  const rows = await db.select().from(faqs).where(eq(faqs.published, true)).orderBy(asc(faqs.sortOrder));
  const schema = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: rows.map((row) => ({ "@type": "Question", name: row.question, acceptedAnswer: { "@type": "Answer", text: row.answer } })) };
  return (
    <LocalizedContent><>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
      <PageHero title="Questions, answered" intro="Search by keyword or pick a topic." />
      <section className="wrap pb-20"><FaqBrowser items={rows.map(({ id, category, question, answer }) => ({ id, category, question, answer }))} /></section>
    </></LocalizedContent>
  );
}
