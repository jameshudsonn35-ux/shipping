import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { statusLabel, statusTone, type Tone } from "@/lib/status";
import { humanise } from "@/lib/format";
import { LocalizedContent, LocalizedText } from "./localized-text";

export function LogoMark({ className = "size-7" }: { className?: string }) {
  // A compass rose reduced to its route lines; the orange bearing is "yours".
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" fill="none">
      <circle cx="16" cy="16" r="14.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M16 1.5v29M1.5 16h29M5.7 5.7l20.6 20.6" stroke="currentColor" strokeWidth="1.2" />
      <path d="M5.7 26.3 26.3 5.7" stroke="var(--color-burnt)" strokeWidth="3" />
      <circle cx="26.3" cy="5.7" r="3.2" fill="var(--color-burnt)" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2.5 font-display text-[21px] font-bold tracking-tight">
      <LogoMark />
      Portolan
    </span>
  );
}

const TONES: Record<Tone, string> = {
  neutral: "bg-sand/70 text-ink",
  active: "bg-ink text-cream",
  attention: "bg-burnt-wash text-burnt-deep",
  done: "bg-moss-wash text-moss",
  stopped: "bg-sand text-muted-deep line-through decoration-1",
};

export function Status({ value, label }: { value: string; label?: string }) {
  const known = statusLabel(value);
  return (
    <span className={`inline-flex h-fit items-center rounded-control px-2 py-1 font-sans text-[13px] leading-none font-medium tracking-normal [word-spacing:normal] whitespace-nowrap ${TONES[statusTone(value)]}`}>
      {label ? <LocalizedText text={label} /> : known === value ? humanise(value) : <LocalizedText text={known} />}
    </span>
  );
}

export function PageHead({ title, intro, children, back }: { title: ReactNode; intro?: ReactNode; children?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-7">
      {back && (
        <Link href={back.href} className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-deep hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden="true" /> <LocalizedText text={back.label} />
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[28px] leading-tight font-bold sm:text-[34px]">{typeof title === "string" ? <LocalizedText text={title} /> : title}</h1>
          {intro && <div className="mt-2 max-w-2xl text-muted-deep"><LocalizedContent>{intro}</LocalizedContent></div>}
        </div>
        {children && <div className="flex flex-wrap items-center gap-3"><LocalizedContent>{children}</LocalizedContent></div>}
      </div>
    </div>
  );
}

export function Panel({ title, action, children, className = "", flush = false }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={`panel min-w-0 ${className}`}>
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sand px-5 py-4">
          <h2 className="text-lg font-bold">{typeof title === "string" ? <LocalizedText text={title} /> : title}</h2>
          <LocalizedContent>{action}</LocalizedContent>
        </div>
      )}
      <div className={flush ? "" : "p-5"}>{children}</div>
    </section>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="px-5 py-12 text-center">
      <p className="font-display text-lg font-bold"><LocalizedText text={title} /></p>
      {typeof children === "string" && <p className="mx-auto mt-1.5 max-w-md text-muted-deep"><LocalizedText text={children} /></p>}
      {action && <div className="mt-5"><LocalizedContent>{action}</LocalizedContent></div>}
    </div>
  );
}

export function Notice({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "attention" | "done" }) {
  const styles = { neutral: "border-sand bg-white", attention: "border-burnt/40 bg-burnt-wash", done: "border-moss/30 bg-moss-wash" }[tone];
  return <div className={`rounded-card border px-4 py-3 text-[15px] ${styles}`}><LocalizedContent>{children}</LocalizedContent></div>;
}

export function Facts({ items, columns = 2 }: { items: [string, ReactNode][]; columns?: 1 | 2 | 3 | 4 }) {
  const grid = { 1: "", 2: "sm:grid-cols-2", 3: "sm:grid-cols-2 lg:grid-cols-3", 4: "grid-cols-2 lg:grid-cols-4" }[columns];
  return (
    <dl className={`grid gap-x-6 gap-y-5 ${grid}`}>
      {items
        .filter(([, value]) => value !== "" && value !== null && value !== undefined)
        .map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-sm text-muted"><LocalizedText text={label} /></dt>
            <dd className="mt-0.5 font-medium break-words"><LocalizedContent>{value}</LocalizedContent></dd>
          </div>
        ))}
    </dl>
  );
}

export function Pagination({ page, pages, params, path }: { page: number; pages: number; params: Record<string, string | undefined>; path: string }) {
  if (pages <= 1) return null;
  const href = (target: number) => {
    const query = new URLSearchParams(Object.entries(params).filter(([key, value]) => value && key !== "page") as [string, string][]);
    query.set("page", String(target));
    return `${path}?${query}`;
  };
  return (
    <nav className="flex items-center justify-between border-t border-sand px-5 py-3 text-sm" aria-label="Pages">
      {page > 1 ? <Link className="link inline-flex items-center gap-1" href={href(page - 1)}><ArrowLeft className="size-4" aria-hidden="true" /><LocalizedText text="Previous" /></Link> : <span />}
      <span className="text-muted-deep"><LocalizedText text="Page {{page}} of {{pages}}" values={{ page, pages }} /></span>
      {page < pages ? <Link className="link inline-flex items-center gap-1" href={href(page + 1)}><LocalizedText text="Next" /><ArrowRight className="size-4" aria-hidden="true" /></Link> : <span />}
    </nav>
  );
}

/** Renders the small text format used by the content editor: "## heading", "- item", paragraphs. */
export function RichText({ body }: { body: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) blocks.push(<ul key={blocks.length} className="my-4 list-disc space-y-1.5 pl-5 marker:text-burnt">{list.map((item) => <li key={item}>{item}</li>)}</ul>);
    list = [];
  };
  for (const line of body.split("\n")) {
    const text = line.trim();
    if (text.startsWith("- ")) list.push(text.slice(2));
    else {
      flush();
      if (text.startsWith("## ")) {
        const heading = text.slice(3);
        blocks.push(<h2 key={blocks.length} id={heading.toLowerCase().replace(/[^a-z0-9]+/g, "-")} className="mt-10 mb-3 scroll-mt-28 text-2xl font-bold first:mt-0">{heading}</h2>);
      } else if (text) blocks.push(<p key={blocks.length} className="my-3">{text}</p>);
    }
  }
  flush();
  return <LocalizedContent><div className="max-w-[68ch] text-[17px] leading-relaxed">{blocks}</div></LocalizedContent>;
}

export function PageHero({ title, intro, children }: { title: string; intro: string; children?: ReactNode }) {
  return (
    <section className="wrap pt-12 pb-10 sm:pt-20 sm:pb-14">
      <h1 className="max-w-4xl text-[40px] leading-[1.04] font-bold sm:text-6xl"><LocalizedText text={title} /></h1>
      <p className="mt-5 max-w-2xl text-lg text-muted-deep"><LocalizedText text={intro} /></p>
      {children && <div className="mt-8"><LocalizedContent>{children}</LocalizedContent></div>}
    </section>
  );
}
