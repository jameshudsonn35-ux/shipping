"use client";

import { useRef, useState, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";

/** Stores the signature as SVG path data, so it stays small and sharp. */
export function SignaturePad() {
  const { t } = useTranslation();
  const [path, setPath] = useState("");
  const drawing = useRef(false);
  const point = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return `${(((event.clientX - box.left) / box.width) * 400).toFixed(1)} ${(((event.clientY - box.top) / box.height) * 150).toFixed(1)}`;
  };
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-sm font-medium"><span id="signature-label">{t("Signature")}</span>{path && <button type="button" className="link" onClick={() => setPath("")}>{t("Clear")}</button>}</div>
      <svg
        viewBox="0 0 400 150" role="img" aria-labelledby="signature-label"
        className="w-full touch-none rounded-control border border-[#cfc5b5] bg-white"
        onPointerDown={(event) => { drawing.current = true; event.currentTarget.setPointerCapture(event.pointerId); const start = point(event); setPath((value) => `${value}M${start}`); }}
        onPointerMove={(event) => { if (!drawing.current) return; const next = point(event); setPath((value) => (value.length < 55_000 ? `${value}L${next}` : value)); }}
        onPointerUp={() => { drawing.current = false; }}
        onPointerCancel={() => { drawing.current = false; }}
      >
        <path d="M30 118H370" stroke="#e6ded1" strokeWidth="1.5" />
        {!path && <text x="200" y="80" textAnchor="middle" fill="#77736C" fontSize="14">{t("Sign here with a finger or pen")}</text>}
        <path d={path} fill="none" stroke="#191919" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <input type="hidden" name="signature" value={path} />
    </div>
  );
}
