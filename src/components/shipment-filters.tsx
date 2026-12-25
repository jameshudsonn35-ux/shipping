"use client";

import Link from "next/link";
import { useTranslation } from "react-i18next";
import { GROUP_LABELS } from "@/lib/status";
import { LocalizedText } from "./localized-text";

export function ShipmentFilters({ path, params }: { path: string; params: Record<string, string | undefined> }) {
  const { t } = useTranslation();
  const href = (group?: string) => {
    const query = new URLSearchParams(Object.entries(params).filter(([key, value]) => value && !["page", "group"].includes(key)) as [string, string][]);
    if (group) query.set("group", group);
    return `${path}${query.size ? `?${query}` : ""}`;
  };
  return (
    <div className="space-y-4 border-b border-sand p-5">
      <form className="grid items-end gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
        {params.group && <input type="hidden" name="group" value={params.group} />}
        <label className="text-sm font-medium"><LocalizedText text="Search" /><input name="q" type="search" defaultValue={params.q} placeholder={t("Tracking number, name or city")} className="control mt-1.5 font-normal" /></label>
        <label className="text-sm font-medium"><LocalizedText text="Booked from" /><input name="from" type="date" defaultValue={params.from} className="control mt-1.5 font-normal" /></label>
        <label className="text-sm font-medium"><LocalizedText text="Booked to" /><input name="to" type="date" defaultValue={params.to} className="control mt-1.5 font-normal" /></label>
        <button className="btn btn-ink"><LocalizedText text="Apply" /></button>
      </form>
      <ul className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1" aria-label={t("Filter by status")}>
        {[["", "All"], ...Object.entries(GROUP_LABELS)].map(([key, label]) => <li key={key}><Link href={href(key || undefined)} aria-current={(params.group ?? "") === key ? "true" : undefined} className={`inline-flex min-h-9 items-center rounded-control px-3 text-sm font-medium whitespace-nowrap ${(params.group ?? "") === key ? "bg-ink text-cream" : "bg-cream hover:bg-sand"}`}><LocalizedText text={label} /></Link></li>)}
      </ul>
    </div>
  );
}
