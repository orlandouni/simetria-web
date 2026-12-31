import { monthLabel } from "@/lib/admin/constants";

/** Quita acentos y mayúsculas para que "ano" encuentre "Año". */
const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Filtra reportes por año y por texto (mes, título o "2026-12"). */
export function filterReports<T extends { month: string; title?: string | null }>(
  items: T[],
  text: string,
  year: string
): T[] {
  const words = plain(text).split(/\s+/).filter(Boolean);
  return items.filter((r) => {
    if (year && !r.month.startsWith(year)) return false;
    const haystack = plain(`${monthLabel(r.month)} ${r.month} ${r.title ?? ""}`);
    return words.every((w) => haystack.includes(w));
  });
}

/** Años que aparecen en los reportes, del más reciente al más viejo. */
export function reportYears(items: { month: string }[]): string[] {
  return [...new Set(items.map((r) => r.month.slice(0, 4)))].sort((a, b) => b.localeCompare(a));
}
