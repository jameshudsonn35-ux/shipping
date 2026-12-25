/** Small server-rendered charts. Values are always readable as text too. */
export function BarChart({ data, format = String, label }: { data: { label: string; value: number }[]; format?: (value: number) => string; label: string }) {
  const max = Math.max(1, ...data.map((item) => item.value));
  return (
    <figure>
      <div className="flex h-44 items-end gap-1.5" role="img" aria-label={`${label}: ${data.map((item) => `${item.label} ${format(item.value)}`).join(", ")}`}>
        {data.map((item) => (
          <div key={item.label} className="group relative flex h-full flex-1 items-end" title={`${item.label}: ${format(item.value)}`}>
            <div className={`w-full transition-colors ${item.value ? "bg-ink group-hover:bg-burnt" : "bg-sand"}`} style={{ height: `${item.value ? Math.max(4, (item.value / max) * 100) : 1.5}%` }} />
          </div>
        ))}
      </div>
      <figcaption className="mt-2 flex justify-between text-sm text-muted"><span>{data[0]?.label}</span><span>Highest: {format(Math.max(0, ...data.map((item) => item.value)))}</span><span>{data[data.length - 1]?.label}</span></figcaption>
    </figure>
  );
}

export function RankChart({ data, format = String, empty }: { data: { label: string; value: number }[]; format?: (value: number) => string; empty: string }) {
  const max = Math.max(1, ...data.map((item) => item.value));
  if (!data.length) return <p className="text-muted-deep">{empty}</p>;
  return <dl className="space-y-3">{data.map((item) => <div key={item.label}><div className="flex justify-between gap-4 text-[15px]"><dt>{item.label}</dt><dd className="font-semibold tabular-nums">{format(item.value)}</dd></div><div className="mt-1 h-1.5 bg-sand"><div className="h-full bg-ink" style={{ width: `${(item.value / max) * 100}%` }} /></div></div>)}</dl>;
}
