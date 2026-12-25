import Link from "next/link";
import { getSettings } from "@/lib/services/platform";
import { paymentMethods } from "@/lib/services/payments";
import { LocalizedNav, LocalizedText } from "./localized-text";
import { Logo } from "./ui";

/* ── Silhouettes. Each is drawn on a ground line at y = 0. ── */

function Wheel({ x, r = 9 }: { x: number; r?: number }) {
  return (
    <>
      <circle cx={x} cy={-r} r={r} />
      <circle cx={x} cy={-r} r={r * 0.4} className="fill-cream/35" />
    </>
  );
}

function Truck({ x, scale = 1 }: { x: number; scale?: number }) {
  return (
    <g transform={`translate(${x} 150) scale(${scale})`}>
      <rect x="0" y="-78" width="172" height="62" rx="2" />
      <path d="M176-14v-46q0-6 6-6h22q7 0 11 7l12 20q7 2 7 10v15z" />
      <path d="M200-59h6q3 0 5 3l8 15h-19z" className="fill-cream/35" />
      <rect x="4" y="-17" width="222" height="6" />
      <Wheel x={26} /><Wheel x={48} /><Wheel x={146} /><Wheel x={208} />
    </g>
  );
}

function Van({ x, scale = 1 }: { x: number; scale?: number }) {
  return (
    <g transform={`translate(${x} 150) scale(${scale})`}>
      <path d="M0-10v-44q0-9 9-9h66q9 0 15 8l15 19q13 3 13 14v12z" />
      <path d="M77-55q6 0 10 6l9 13H71v-19z" className="fill-cream/35" />
      <Wheel x={25} r={10} /><Wheel x={92} r={10} />
    </g>
  );
}

function Containers({ x, rows }: { x: number; rows: number[] }) {
  return (
    <g transform={`translate(${x} 150)`}>
      {rows.map((offset, row) => (
        <g key={row} transform={`translate(${offset} ${-27 * (row + 1)})`}>
          <rect width="94" height="26" rx="1" />
          {Array.from({ length: 10 }, (_, index) => <path key={index} d={`M${9 + index * 8.5} 4v18`} className="stroke-cream/15" strokeWidth="1.5" />)}
        </g>
      ))}
    </g>
  );
}

function Plane({ x, y, scale = 1, tilt = 0 }: { x: number; y: number; scale?: number; tilt?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${scale})`}>
      <path d="M4-10-14-44H4l28 27h108q30 0 42 14 3 8-16 12H40Q12 8 4-10z" />
      <path d="M92 0 44 34h18l62-32zM22-12-4-20h12l26 8z" />
      <ellipse cx="86" cy="17" rx="13" ry="5" />
    </g>
  );
}

function Crane({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 150)`} fill="none" stroke="currentColor" strokeWidth="5">
      <path d="M0 0v-118M46 0v-118M-50-104H120M0-60h46M0-60l46 56M23-140v36M23-138l90 32M23-138l-66 32" strokeWidth="4" />
      <path d="M92-104v26" strokeWidth="2" />
      <rect x="78" y="-78" width="30" height="13" fill="currentColor" stroke="none" />
    </g>
  );
}

function TransportSilhouette() {
  return (
    <svg viewBox="0 0 1600 150" preserveAspectRatio="xMidYMax slice" className="block h-24 w-full sm:h-32 lg:h-auto" aria-hidden="true">
      {/* Distant layer reads as a shadow */}
      <g className="fill-ink/15 text-ink/15">
        <Crane x={210} /><Crane x={1130} />
        <Containers x={330} rows={[0, 6, 0]} /><Containers x={428} rows={[0, 0]} />
        <Containers x={960} rows={[0, -5, 4]} /><Containers x={1266} rows={[0, 8, 2]} />
        <Plane x={520} y={56} scale={0.62} tilt={-9} /><Plane x={1290} y={42} scale={0.42} tilt={-6} />
        <Truck x={690} scale={0.8} />
      </g>
      {/* Foreground merges into the footer */}
      <g className="fill-ink text-ink">
        <Containers x={-20} rows={[0, 5]} /><Containers x={78} rows={[0]} />
        <Truck x={210} />
        <Van x={500} />
        <Containers x={650} rows={[0, -4]} />
        <Plane x={800} y={58} scale={0.95} tilt={-5} />
        <Van x={850} scale={0.85} />
        <Truck x={1010} scale={0.92} />
        <Containers x={1290} rows={[0]} /><Containers x={1388} rows={[0, 4, 0]} />
        <Van x={1505} scale={0.9} />
        <rect x="0" y="147" width="1600" height="4" />
      </g>
    </svg>
  );
}

const COLUMNS: [string, [string, string][]][] = [
  ["Quick links", [["Home", "/"], ["About Us", "/about"], ["Shipping Services", "/services"], ["Track Shipment", "/track"], ["Shipping Calculator", "/calculator"]]],
  ["Customer support", [["Contact Us", "/contact"], ["FAQ", "/faq"], ["Help Center", "/support"], ["Shipping Policy", "/policies/shipping-policy"], ["Restricted Items", "/policies/restricted-items"]]],
  ["Business", [["Corporate Shipping", "/business"], ["Bulk Shipping", "/business#bulk"], ["Business Accounts", "/business#accounts"], ["Partnership Inquiries", "/contact?category=Partnership"]]],
];

const SOCIAL_PATHS: Record<string, string> = {
  Instagram: "M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zm5 5.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM17.5 6.4v.1",
  LinkedIn: "M4 9v11M4 4v.1M9 20V9M9 13.5C9 11 11 9 13.700 9S18 11 18 13.500V20",
  X: "M4 4l16 16M20 4 4 20",
};

export async function Footer() {
  const [settings, methods] = await Promise.all([getSettings(), paymentMethods()]);
  const socials = ([["Instagram", settings["social.instagram"]], ["LinkedIn", settings["social.linkedin"]], ["X", settings["social.x"]]] as const).filter(([, url]) => /^https:\/\//.test(url));
  const accepted = [methods.card && "Cards", methods.bank_transfer && !methods.bankIsPlaceholder && "Bank transfer", methods.crypto && "Cryptocurrency"].filter((value): value is string => Boolean(value));
  const extra = [1, 2].map((index) => [settings[`footer.link_${index}_label` as "footer.link_1_label"], settings[`footer.link_${index}_url` as "footer.link_1_url"]]).filter(([label, url]) => label && /^(\/|https:\/\/)/.test(url));

  return (
    <footer className="no-print mt-auto pt-10">
      <TransportSilhouette />
      <div className="-mt-px bg-ink text-cream">
        <div className="wrap grid gap-10 pt-12 pb-14 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr] lg:pt-16">
          <div>
            <Logo />
            <p className="mt-5 max-w-xs text-cream/70"><LocalizedText text={settings["company.intro"]} /></p>
            {socials.length > 0 && (
              <ul className="mt-6 flex gap-2">
                {socials.map(([name, url]) => (
                  <li key={name}>
                    <a href={url} aria-label={name} rel="noreferrer" target="_blank" className="grid size-10 place-items-center rounded-control border border-cream/20 transition hover:border-burnt hover:text-burnt">
                      <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d={SOCIAL_PATHS[name]} /></svg>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {COLUMNS.map(([title, links]) => (
            <LocalizedNav key={title} label={title}>
              <h2 className="text-base font-bold"><LocalizedText text={title} /></h2>
              <ul className="mt-4 space-y-1">
                {[...links, ...(title === "Business" ? (extra as [string, string][]) : [])].map(([label, href]) => (
                  <li key={label}><Link href={href} className="inline-block py-1.5 text-cream/70 decoration-burnt decoration-2 underline-offset-[6px] transition hover:text-cream hover:underline"><LocalizedText text={label} /></Link></li>
                ))}
              </ul>
            </LocalizedNav>
          ))}
        </div>
        <div className="border-t border-cream/15">
          <div className="wrap flex flex-col gap-4 py-6 text-sm text-cream/65 lg:flex-row lg:items-center lg:justify-between">
            <p>© {new Date().getUTCFullYear()} {settings["company.name"]}</p>
            <ul className="flex flex-wrap gap-x-6 gap-y-2">
              {[["Privacy Policy", "privacy"], ["Terms and Conditions", "terms"], ["Cookie Policy", "cookies"], ["Customs and Duties", "customs"]].map(([label, slug]) => (
                <li key={slug}><Link href={`/policies/${slug}`} className="hover:text-cream"><LocalizedText text={label} /></Link></li>
              ))}
            </ul>
            {accepted.length > 0 && <p><LocalizedText text="We accept" /> {accepted.map((method, index) => <span key={method}>{index > 0 ? ", " : ""}<LocalizedText text={method} /></span>)}</p>}
          </div>
        </div>
      </div>
    </footer>
  );
}
