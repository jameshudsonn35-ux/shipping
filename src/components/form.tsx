"use client";

import { createContext, useActionState, useContext, useEffect, useId, useRef, useState, startTransition, type ComponentProps, type ReactNode } from "react";
import Script from "next/script";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { LoaderCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ActionState } from "@/lib/action";

const FormContext = createContext<{ errors: Record<string, string | undefined>; pending: boolean; state: ActionState }>({ errors: {}, pending: false, state: null });

type TurnstileApi = {
  render: (container: string, options: { sitekey: string; action: string; theme: "light" }) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

type Action = (state: ActionState, form: FormData) => Promise<ActionState>;
type Confirmation = string | { text: string; values: Record<string, number | string> };

/** Form shell: pending state, field errors, result message, optional confirmation and redirect. */
export function ActionForm({
  action,
  children,
  className = "space-y-4",
  confirm,
  encType,
  reset = false,
  quiet = false,
}: {
  action: Action;
  children: ReactNode;
  className?: string;
  confirm?: Confirmation;
  encType?: ComponentProps<"form">["encType"];
  reset?: boolean;
  quiet?: boolean;
}) {
  const [state, dispatch, pending] = useActionState(action, null);
  const { t } = useTranslation();
  const form = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const messageTone = state?.messageTone ?? (state?.ok ? "success" : "error");
  const messageStyle = {
    neutral: "border-sand bg-white text-ink",
    success: "border-moss/30 bg-moss-wash text-moss",
    error: "border-burnt/40 bg-burnt-wash text-burnt-deep",
  }[messageTone];

  useEffect(() => {
    if (!state) return;
    if (state.redirect) {
      if (/^https?:\/\//.test(state.redirect)) window.location.assign(state.redirect);
      else router.push(state.redirect);
      router.refresh();
    } else if (state.ok) {
      if (reset) form.current?.reset();
      router.refresh();
    } else if (state.errors) {
      form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
  }, [state, reset, router]);

  return (
    <FormContext.Provider value={{ errors: state?.errors ?? {}, pending, state }}>
      <form
        ref={form}
        className={className}
        encType={encType}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (confirm && !window.confirm(typeof confirm === "string" ? t(confirm) : t(confirm.text, confirm.values))) return;
          const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
          const data = new FormData(event.currentTarget);
          if (submitter?.name) data.set(submitter.name, submitter.value);
          startTransition(() => dispatch(data));
        }}
      >
        {children}
        <div role="status" aria-live="polite" className={state?.message && !(quiet && state.ok) ? "" : "hidden"}>
          {state?.message && (
            <p className={`rounded-control border px-3 py-2 text-sm font-medium ${messageStyle}`}>{t(state.message)}</p>
          )}
        </div>
      </form>
    </FormContext.Provider>
  );
}

export function Submit({ children, className = "btn btn-ink", ...props }: ComponentProps<"button">) {
  const { pending } = useContext(FormContext);
  const { t } = useTranslation();
  return (
    <button type="submit" className={className} disabled={pending} {...props}>
      {pending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
      {typeof children === "string" ? t(children) : children}
    </button>
  );
}

type FieldProps = { label: string; hint?: ReactNode; wide?: boolean; error?: string };

function Frame({ id, name, label, hint, wide, error, children }: FieldProps & { id: string; name?: string; children: (props: { id: string; "aria-invalid"?: boolean; "aria-describedby"?: string }) => ReactNode }) {
  const { errors } = useContext(FormContext);
  const { t } = useTranslation();
  const message = error ?? (name ? errors[name] : undefined);
  return (
    <div className={wide ? "sm:col-span-full" : "min-w-0"}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{t(label)}</label>
      {children({ id, "aria-invalid": message ? true : undefined, "aria-describedby": message || hint ? `${id}-note` : undefined })}
      {(message || hint) && <p id={`${id}-note`} className={`mt-1.5 text-sm ${message ? "font-medium text-burnt-deep" : "text-muted"}`}>{message ? t(message) : typeof hint === "string" ? t(hint) : hint}</p>}
    </div>
  );
}

export function Input({ label, hint, wide, error, className = "", ...props }: FieldProps & ComponentProps<"input">) {
  const id = useId();
  const { t } = useTranslation();
  return <Frame {...{ id, label, hint, wide, error }} name={props.name}>{(aria) => <input {...aria} {...props} placeholder={typeof props.placeholder === "string" ? t(props.placeholder) : props.placeholder} className={`control ${className}`} />}</Frame>;
}

export function ImageUpload({ name, label, hint, image, accept, wide = true }: Omit<FieldProps, "hint"> & { name: string; image: string; accept: string; hint?: string }) {
  const id = useId();
  const { t } = useTranslation();
  const [preview, setPreview] = useState<string | null>(null);
  const previewUrl = useRef<string | null>(null);
  const { errors } = useContext(FormContext);

  useEffect(() => () => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
  }, []);

  return (
    <div className={wide ? "sm:col-span-full min-w-0" : "min-w-0"}>
      <input type="hidden" name="image" value={image} />
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{t(label)}</label>
      <input
        id={id}
        name={name}
        type="file"
        accept={accept}
        aria-invalid={errors.image ? true : undefined}
        aria-describedby={errors.image || hint ? `${id}-note` : undefined}
        className="control"
        onChange={(event) => {
          if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
          const file = event.currentTarget.files?.[0];
          previewUrl.current = file ? URL.createObjectURL(file) : null;
          setPreview(previewUrl.current);
        }}
      />
      {(errors.image || hint) && <p id={`${id}-note`} className={`mt-1.5 text-sm ${errors.image ? "font-medium text-burnt-deep" : "text-muted"}`}>{errors.image ? t(errors.image) : hint ? t(hint) : null}</p>}
      {(preview || image) && (
        <div className="relative mt-4 aspect-[16/7] overflow-hidden rounded-control border border-sand bg-sand">
          <Image src={preview ?? image} alt={t("Slide image preview")} fill unoptimized className="object-cover" />
        </div>
      )}
    </div>
  );
}

export function Textarea({ label, hint, wide = true, error, ...props }: FieldProps & ComponentProps<"textarea">) {
  const id = useId();
  const { t } = useTranslation();
  return <Frame {...{ id, label, hint, wide, error }} name={props.name}>{(aria) => <textarea rows={4} {...aria} {...props} placeholder={typeof props.placeholder === "string" ? t(props.placeholder) : props.placeholder} className="control" />}</Frame>;
}

export type Option = { value: string; label: string } | string;
export function Select({ label, hint, wide, error, options, placeholder, ...props }: FieldProps & ComponentProps<"select"> & { options: Option[]; placeholder?: string }) {
  const id = useId();
  const { t } = useTranslation();
  return (
    <Frame {...{ id, label, hint, wide, error }} name={props.name}>
      {(aria) => (
        <select {...aria} {...props} className="control">
          {placeholder && <option value="">{t(placeholder)}</option>}
          {options.map((option) => {
            const { value, label: text } = typeof option === "string" ? { value: option, label: option } : option;
            return <option key={value} value={value}>{t(text)}</option>;
          })}
        </select>
      )}
    </Frame>
  );
}

export function Checkbox({ label, wide = true, ...props }: { label: ReactNode; wide?: boolean } & Omit<ComponentProps<"input">, "type">) {
  const { errors } = useContext(FormContext);
  const { t } = useTranslation();
  const message = props.name ? errors[props.name] : undefined;
  return (
    <div className={wide ? "sm:col-span-full" : ""}>
      <label className="flex min-h-6 cursor-pointer items-start gap-2.5 text-[15px]">
        <input type="checkbox" aria-invalid={message ? true : undefined} {...props} className="mt-0.5 size-[18px] shrink-0 accent-burnt" />
        <span>{typeof label === "string" ? t(label) : label}</span>
      </label>
      {message && <p className="mt-1 text-sm font-medium text-burnt-deep">{t(message)}</p>}
    </div>
  );
}

/** Honeypot: invisible to people, tempting to bots. */
export function Trap() {
  const { t } = useTranslation();
  return (
    <div className="absolute -left-[9999px]" aria-hidden="true">
      <label>{t("Leave this empty")}<input name="website" tabIndex={-1} autoComplete="off" /></label>
    </div>
  );
}

export function TurnstileField({ siteKey, action }: { siteKey: string; action: "register" | "login" | "forgot-password" | "reset-password" | "contact" }) {
  const { state } = useContext(FormContext);
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const [scriptReady, setScriptReady] = useState(false);
  const containerId = useId().replace(/:/g, "");

  useEffect(() => {
    if (!scriptReady || !container.current || !window.turnstile) return;
    const turnstile = window.turnstile;
    widgetId.current = turnstile.render(`#${containerId}`, { sitekey: siteKey, action, theme: "light" });
    return () => {
      if (widgetId.current) turnstile.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [action, containerId, scriptReady, siteKey]);

  useEffect(() => {
    if (state && widgetId.current) window.turnstile?.reset(widgetId.current);
  }, [state]);

  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={() => setScriptReady(true)} />
      <div id={containerId} ref={container} />
    </>
  );
}
