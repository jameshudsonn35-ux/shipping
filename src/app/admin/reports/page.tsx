import type { Metadata } from "next";
import { sql } from "drizzle-orm";
import { Empty, PageHead, Panel } from "@/components/ui";
import { db } from "@/db";
import { invoices, payments } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage() {
  await requirePermission("reports.view");
  const month = (column: unknown) => sql<string>`to_char(${column} at time zone 'UTC', 'YYYY-MM')`;
  const [billed, received] = await Promise.all([
    db.select({ month: month(invoices.createdAt), currency: invoices.currency, total: sql<string>`sum(${invoices.total})`, tax: sql<string>`sum(${invoices.taxTotal})`, open: sql<string>`sum(case when ${invoices.status} in ('open','partially_paid') then ${invoices.total} - ${invoices.amountPaid} else 0 end)` }).from(invoices).where(sql`${invoices.status} <> 'void'`).groupBy(sql`1`, invoices.currency).orderBy(sql`1 desc`).limit(36),
    db.select({ month: month(payments.verifiedAt), currency: payments.currency, received: sql<string>`sum(${payments.amountReceived})`, refunded: sql<string>`sum(${payments.amountRefunded})` }).from(payments).where(sql`${payments.verifiedAt} is not null`).groupBy(sql`1`, payments.currency),
  ]);
  return (
    <>
      <PageHead title="Reports" intro="Amounts stay in the currency they were billed in." />
      <Panel title="Export to a spreadsheet">
        <form className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]"><label className="text-sm font-medium">From<input name="from" type="date" className="control mt-1.5" /></label><label className="text-sm font-medium">To<input name="to" type="date" className="control mt-1.5" /></label><div className="flex flex-wrap gap-2">{["shipments", "invoices", "payments"].map((type) => <button key={type} formAction={`/api/reports/${type}`} className="btn btn-ink capitalize">{type}</button>)}</div></form>
        <p className="mt-3 text-sm text-muted-deep">CSV files. Leave the dates empty to export everything. Each export is recorded in the audit log.</p>
      </Panel>
      <Panel title="By month" className="mt-6" flush>
        {billed.length ? <table className="rtable"><thead><tr><th>Month</th><th>Billed</th><th>Of which tax</th><th>Verified payments</th><th>Refunded</th><th>Outstanding</th></tr></thead><tbody>{billed.map((row) => { const match = received.find((item) => item.month === row.month && item.currency === row.currency); return <tr key={`${row.month}-${row.currency}`}><td data-label="Month" className="font-medium">{row.month}</td><td data-label="Billed">{formatMoney(row.total, row.currency)}</td><td data-label="Tax">{formatMoney(row.tax, row.currency)}</td><td data-label="Verified">{formatMoney(match?.received ?? 0, row.currency)}</td><td data-label="Refunded">{formatMoney(match?.refunded ?? 0, row.currency)}</td><td data-label="Outstanding">{formatMoney(row.open, row.currency)}</td></tr>; })}</tbody></table> : <Empty title="No invoices yet" />}
      </Panel>
    </>
  );
}
