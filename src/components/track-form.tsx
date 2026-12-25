"use client";

import { useActionState, useEffect, useId, startTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { findShipment } from "@/app/actions/public";

export function TrackForm({ dark = false, initial = "" }: { dark?: boolean; initial?: string }) {
  const [state, dispatch, pending] = useActionState(findShipment, null);
  const router = useRouter();
  const { t } = useTranslation();
  const id = useId();
  const error = state?.errors?.tracking;
  useEffect(() => {
    if (state?.redirect) router.push(state.redirect);
  }, [state, router]);
  const busy = pending || Boolean(state?.redirect);
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => dispatch(data));
      }}
    >
      <label htmlFor={id} className="mb-2 block text-sm font-medium">{t("Tracking number")}</label>
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <input
          id={id}
          name="tracking"
          defaultValue={initial}
          placeholder={t("For example PTL7K2M9QX4TB")}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="control min-h-[52px] flex-1 font-display text-lg font-semibold uppercase placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:normal-case"
        />
        <button className="btn btn-accent min-h-[52px] px-7" disabled={busy}>
          {busy ? <LoaderCircle className="size-5 animate-spin" aria-hidden="true" /> : <Search className="size-5" aria-hidden="true" />}
          {busy ? t("Searching") : t("Track shipment")}
        </button>
      </div>
      <p id={`${id}-error`} role="alert" className={error ? `mt-2.5 text-[15px] font-medium ${dark ? "text-[#f0a283]" : "text-burnt-deep"}` : "hidden"}>{error}</p>
    </form>
  );
}
