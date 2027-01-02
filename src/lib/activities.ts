import { formatDate, monthLabel } from "@/lib/admin/constants";

/** Una actividad del reporte que se le manda al cliente. */
export type ActivityItem = {
  kind: string; // ver ACTIVITY_KINDS
  date: string; // "2026-12-16"
  title: string;
  detail?: string | null; // "Instagram · Reel", "24 fotos"...
  person?: string | null; // solo si se eligió mostrar quién lo hizo
};

/** Secciones del reporte, en el orden en que se muestran. */
export const ACTIVITY_KINDS: { value: string; label: string }[] = [
  { value: "publicacion", label: "Publicaciones" },
  { value: "contenido", label: "Creación de contenido" },
  { value: "fotoshoot", label: "Fotoshoots" },
  { value: "diseno", label: "Diseño" },
  { value: "web", label: "Página web" },
  { value: "soporte", label: "Soporte y cambios" },
  { value: "reunion", label: "Reuniones" },
  { value: "otro", label: "Otras actividades" },
];

const kindOf = (value: string) => (ACTIVITY_KINDS.some((k) => k.value === value) ? value : "otro");

/** Actividades por sección, solo las secciones que tienen algo, por fecha. */
export function groupActivities<T extends { kind: string; date: string }>(items: T[]) {
  return ACTIVITY_KINDS.map((k) => ({
    ...k,
    items: items.filter((i) => kindOf(i.kind) === k.value).sort((a, b) => a.date.localeCompare(b.date)),
  })).filter((g) => g.items.length > 0);
}

/** "Diciembre de 2026" si es un mes completo; si no, "1 dic 2026 al 15 dic 2026". */
export function periodLabel(from: string, to: string): string {
  const [y, m] = from.split("-").map(Number);
  const lastDay = `${from.slice(0, 7)}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
  if (from.endsWith("-01") && to === lastDay) return monthLabel(from.slice(0, 7));
  return `${formatDate(from)} al ${formatDate(to)}`;
}

export const activityTitle = (r: { from: string; to: string }) => `Actividades: ${periodLabel(r.from, r.to)}`;

/** El reporte completo en texto, para que el correo sirva aunque el cliente no entre al portal. */
export function activityEmail(
  r: { from: string; to: string; message?: string | null; items: ActivityItem[] },
  client: { name: string; contactName?: string | null }
): { subject: string; body: string } {
  const sections = groupActivities(r.items).map(
    (g) =>
      `${g.label} (${g.items.length})\n` +
      g.items
        .map((i) => `- ${formatDate(i.date)}: ${[i.title, i.detail, i.person].filter(Boolean).join(" · ")}`)
        .join("\n")
  );
  return {
    subject: `Lo que trabajamos para ${client.name}: ${periodLabel(r.from, r.to)}`,
    body: [
      `Hola${client.contactName ? ` ${client.contactName.split(" ")[0]}` : ""},`,
      `Este es el resumen de lo que trabajamos para ${client.name} (${periodLabel(r.from, r.to)}).`,
      ...(r.message?.trim() ? [r.message.trim()] : []),
      ...sections,
      "También lo puedes ver y guardar en PDF en tu portal, en la sección Reportes:\nhttps://simetria-agencia.com/portal",
      "Equipo Simetría",
    ].join("\n\n"),
  };
}
