"use client";

import { Printer } from "lucide-react";
import { useTranslation } from "react-i18next";

export function PrintButton({ label, className = "btn btn-line" }: { label?: string; className?: string }) {
  const { t } = useTranslation();
  return <button type="button" className={`no-print ${className}`} onClick={() => window.print()}><Printer className="size-4" aria-hidden="true" />{t(label ?? "Print or save as PDF")}</button>;
}
