"use client";

import Link from "next/link";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { Input } from "./form";

export function FaqBrowser({ items }: { items: { id: string; category: string; question: string; answer: string }[] }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState("All");
  const topics = ["All", ...new Set(items.map((item) => item.category))];
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = items.filter((item) => (topic === "All" || item.category === topic) && words.every((word) => `${item.question} ${item.answer}`.toLowerCase().includes(word)));
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[260px_1fr] lg:gap-14">
      <div className="space-y-5 lg:sticky lg:top-24">
        <Input label={t("Search")} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("For example customs")} />
        <ul className="flex flex-wrap gap-1.5 lg:flex-col" aria-label={t("Topics")}>
          {topics.map((name) => <li key={name}><button type="button" aria-pressed={topic === name} onClick={() => setTopic(name)} className={`min-h-10 rounded-control px-3 text-left font-medium transition lg:w-full ${topic === name ? "bg-ink text-cream" : "hover:bg-sand"}`}>{t(name)}</button></li>)}
        </ul>
      </div>
      <div className="border-t border-ink/20" aria-live="polite">
        {shown.map((item) => (
          <details key={item.id} className="group border-b border-ink/20">
            <summary className="flex items-center justify-between gap-6 py-5 font-display text-lg font-semibold">{t(item.question)}<Plus className="size-5 shrink-0 transition-transform duration-300 group-open:rotate-45" aria-hidden="true" /></summary>
            <p className="max-w-2xl pb-6 text-muted-deep">{t(item.answer)}</p>
          </details>
        ))}
        {!shown.length && <p className="py-10 text-lg">{t("Nothing matches that search.")} <Link href="/contact" className="link">{t("Ask us directly")}</Link></p>}
      </div>
    </div>
  );
}
