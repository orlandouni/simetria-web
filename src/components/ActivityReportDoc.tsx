import { formatDate } from "@/lib/admin/constants";
import { groupActivities, periodLabel, type ActivityItem } from "@/lib/activities";

/** Reporte de actividades ya armado. Lo usan el panel (vista previa / PDF) y el portal del cliente. */
export default function ActivityReportDoc({
  clientName,
  from,
  to,
  message,
  items,
}: {
  clientName: string;
  from: string;
  to: string;
  message?: string | null;
  items: ActivityItem[];
}) {
  const groups = groupActivities(items);
  return (
    <article className="h-fit rounded-sm border border-ink/10 bg-white p-5 text-ink shadow-sm sm:p-8 print:border-0 print:p-0 print:shadow-none">
      <header className="flex items-start justify-between gap-4 border-b border-ink/10 pb-5">
        <div>
          <p className="text-sm text-ink/60">Reporte de actividades</p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight">{clientName}</h2>
          <p className="text-sm text-ink/60">{periodLabel(from, to)}</p>
        </div>
        <p className="font-display text-lg font-bold tracking-tight">
          SIMETRÍA<span className="text-azul">.</span>
        </p>
      </header>

      {message?.trim() && <p className="mt-5 whitespace-pre-line text-sm text-ink/80">{message}</p>}

      {groups.length === 0 ? (
        <p className="mt-6 text-sm text-ink/50">Sin actividades en este periodo.</p>
      ) : (
        groups.map((g) => (
          <section key={g.value} className="mt-6">
            <h3 className="font-display text-lg font-bold">
              {g.label} <span className="text-sm font-normal text-ink/50">{g.items.length}</span>
            </h3>
            <ul className="mt-1 divide-y divide-ink/10">
              {g.items.map((it, i) => (
                <li key={i} className="flex break-inside-avoid gap-4 py-2 text-sm">
                  <span className="w-24 shrink-0 text-ink/50">{formatDate(it.date)}</span>
                  <span className="min-w-0 break-words">
                    {it.title}
                    {(it.detail || it.person) && (
                      <span className="block text-xs text-ink/50">
                        {[it.detail, it.person].filter(Boolean).join(" · ")}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </article>
  );
}
