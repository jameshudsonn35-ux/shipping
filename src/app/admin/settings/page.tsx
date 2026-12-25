import type { Metadata } from "next";
import { saveSettings } from "@/app/actions/staff";
import { ActionForm, Input, Submit, Textarea } from "@/components/form";
import { PageHead, Panel } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { getSettings, SETTING_FIELDS } from "@/lib/services/platform";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requirePermission("config.manage");
  const values = await getSettings();
  return (
    <div className="max-w-3xl">
      <PageHead title="Settings" />
      <ActionForm action={saveSettings} className="space-y-6">
        {[...new Set(SETTING_FIELDS.map((field) => field.group))].map((group) => <Panel key={group} title={group}><div className="grid gap-4 sm:grid-cols-2">{SETTING_FIELDS.filter((field) => field.group === group).map((field) => ["company.intro", "company.hours"].includes(field.key) ? <Textarea key={field.key} label={field.label} name={field.key} rows={2} defaultValue={values[field.key]} /> : <Input key={field.key} label={field.label} name={field.key} defaultValue={values[field.key]} wide={field.label.length > 40} />)}</div></Panel>)}
        <Submit className="btn btn-accent">Save settings</Submit>
      </ActionForm>
    </div>
  );
}
