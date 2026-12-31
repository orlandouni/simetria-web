export type Option = { value: string; label: string; color: string };

export const LEAD_STATUSES: Option[] = [
  { value: "nuevo", label: "Nuevo", color: "bg-azul/10 text-azul border-azul/30" },
  { value: "contactado", label: "Contactado", color: "bg-amber-50 text-amber-700 border-amber-300" },
  { value: "propuesta", label: "Propuesta enviada", color: "bg-violet-50 text-violet-700 border-violet-300" },
  { value: "ganado", label: "Ganado", color: "bg-emerald-50 text-emerald-700 border-emerald-300" },
  { value: "perdido", label: "Perdido", color: "bg-ink/5 text-ink/50 border-ink/15" },
];

export const CLIENT_STATUSES: Option[] = [
  { value: "activo", label: "Activo", color: "bg-emerald-50 text-emerald-700 border-emerald-300" },
  { value: "pausado", label: "Pausado", color: "bg-amber-50 text-amber-700 border-amber-300" },
  { value: "terminado", label: "Terminado", color: "bg-ink/5 text-ink/50 border-ink/15" },
];

export const POST_STATUSES: Option[] = [
  { value: "idea", label: "Idea", color: "bg-ink/5 text-ink/60 border-ink/15" },
  { value: "diseno", label: "En diseño", color: "bg-amber-50 text-amber-700 border-amber-300" },
  { value: "aprobacion", label: "En aprobación", color: "bg-violet-50 text-violet-700 border-violet-300" },
  { value: "programado", label: "Programado", color: "bg-azul/10 text-azul border-azul/30" },
  { value: "publicado", label: "Publicado", color: "bg-emerald-50 text-emerald-700 border-emerald-300" },
];

// Colores fuertes a propósito: en el calendario distinguen la red de los tipos de
// actividad (TASK_TYPES), que van en tonos claros.
export const NETWORKS: Option[] = [
  { value: "instagram", label: "Instagram", color: "bg-pink-600 text-white border-pink-600" },
  { value: "tiktok", label: "TikTok", color: "bg-ink text-paper border-ink" },
  { value: "facebook", label: "Facebook", color: "bg-blue-600 text-white border-blue-600" },
  { value: "otro", label: "Otra", color: "bg-teal-700 text-white border-teal-700" },
];

export const POST_FORMATS = ["Post", "Carrusel", "Reel", "Historia", "Video"];

export const SERVICES: Option[] = [
  { value: "redes", label: "Redes sociales", color: "" },
  { value: "fotoshoot", label: "Fotoshoots", color: "" },
  { value: "web", label: "Páginas web", color: "" },
  { value: "otro", label: "Otro", color: "" },
];

export function findOption(list: Option[], value?: string | null): Option {
  return list.find((o) => o.value === value) ?? list[0];
}

export function labelOf(list: Option[], value?: string | null): string {
  return list.find((o) => o.value === value)?.label ?? value ?? "";
}

export const money = (n?: number | null) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(n ?? 0);

export const num = (n?: number | null) => new Intl.NumberFormat("es-MX").format(n ?? 0);

/** "2026-12-16" en hora local */
export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function monthKey(d: Date): string {
  return toISODate(d).slice(0, 7);
}

export function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  const s = new Date(y, m - 1, 1).toLocaleDateString("es-MX", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function formatDate(iso?: string | null): string {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
}

export const LEAD_SOURCES: Option[] = [
  { value: "web", label: "Formulario web", color: "" },
  { value: "instagram", label: "Instagram", color: "" },
  { value: "tiktok", label: "TikTok", color: "" },
  { value: "whatsapp", label: "WhatsApp", color: "" },
  { value: "facebook", label: "Facebook", color: "" },
  { value: "referido", label: "Recomendación", color: "" },
  { value: "otro", label: "Otro", color: "" },
];

// ---------- Equipo ----------
export const ROLES: Option[] = [
  { value: "admin", label: "Administrador", color: "bg-ink text-paper border-ink" },
  { value: "desarrollador", label: "Desarrollador", color: "bg-violet-50 text-violet-700 border-violet-300" },
  { value: "community", label: "Community manager", color: "bg-azul/10 text-azul border-azul/30" },
  { value: "disenador", label: "Diseñadora", color: "bg-pink-50 text-pink-700 border-pink-300" },
  { value: "creador", label: "Creador de contenido", color: "bg-amber-50 text-amber-700 border-amber-300" },
  { value: "fotografo", label: "Fotógrafo", color: "bg-emerald-50 text-emerald-700 border-emerald-300" },
];
/** Grupos con acceso total. Si alguien está en varios, se muestra el primero. */
export const ADMIN_GROUPS = ["desarrollador", "admin", "disenador"];
/** De los anteriores, los que manejan las tareas de otros (asignar, editar, aprobar, borrar). */
export const ASSIGN_GROUPS = ["desarrollador", "admin"];
export const TEAM_GROUPS = ROLES.map((r) => r.value);

// ---------- Cobros ----------
export const PAYMENT_STATUSES: Option[] = [
  { value: "pendiente", label: "Pendiente", color: "bg-amber-50 text-amber-700 border-amber-300" },
  { value: "vencido", label: "Vencido", color: "bg-red-50 text-red-700 border-red-300" },
  { value: "pagado", label: "Pagado", color: "bg-emerald-50 text-emerald-700 border-emerald-300" },
  { value: "cancelado", label: "Cancelado", color: "bg-ink/5 text-ink/50 border-ink/15" },
];

export const PAYMENT_METHODS: Option[] = [
  { value: "transferencia", label: "Transferencia", color: "" },
  { value: "efectivo", label: "Efectivo", color: "" },
  { value: "tarjeta", label: "Tarjeta", color: "" },
  { value: "deposito", label: "Depósito", color: "" },
  { value: "otro", label: "Otro", color: "" },
];

/** Estado real de un cobro: "pendiente" con fecha pasada = "vencido". */
export function paymentStatus(p: { status: string; dueDate: string }, today: string): string {
  if (p.status === "pendiente" && p.dueDate < today) return "vencido";
  return p.status;
}

// ---------- Cotizaciones ----------
export const QUOTE_STATUSES: Option[] = [
  { value: "borrador", label: "Borrador", color: "bg-ink/5 text-ink/60 border-ink/15" },
  { value: "enviada", label: "Enviada", color: "bg-azul/10 text-azul border-azul/30" },
  { value: "aceptada", label: "Aceptada", color: "bg-emerald-50 text-emerald-700 border-emerald-300" },
  { value: "rechazada", label: "Rechazada", color: "bg-red-50 text-red-700 border-red-300" },
];

export const BILLING: Option[] = [
  { value: "mensual", label: "Mensual", color: "" },
  { value: "unico", label: "Pago único", color: "" },
];

export const IVA = 0.16;

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return toISODate(new Date(y, m - 1, d + days));
}

// ---------- Tareas ----------
export const TASK_STATUSES: Option[] = [
  { value: "pendiente", label: "Pendiente", color: "bg-ink/5 text-ink/60 border-ink/15" },
  { value: "en_progreso", label: "En progreso", color: "bg-amber-50 text-amber-700 border-amber-300" },
  { value: "revision", label: "En revisión", color: "bg-violet-50 text-violet-700 border-violet-300" },
  { value: "completada", label: "Completada", color: "bg-emerald-50 text-emerald-700 border-emerald-300" },
];

export const PRIORITIES: Option[] = [
  { value: "baja", label: "Baja", color: "bg-ink/5 text-ink/50 border-ink/15" },
  { value: "normal", label: "Normal", color: "bg-azul/10 text-azul border-azul/30" },
  { value: "alta", label: "Alta", color: "bg-red-50 text-red-700 border-red-300" },
];

export const TASK_TYPES: Option[] = [
  { value: "publicacion", label: "Publicación", color: "bg-azul/10 text-azul border-azul/30" },
  { value: "contenido", label: "Creación de contenido", color: "bg-amber-50 text-amber-700 border-amber-300" },
  { value: "fotoshoot", label: "Fotoshoot", color: "bg-emerald-50 text-emerald-700 border-emerald-300" },
  { value: "diseno", label: "Diseño", color: "bg-pink-50 text-pink-700 border-pink-300" },
  { value: "web", label: "Actualización de página", color: "bg-violet-50 text-violet-700 border-violet-300" },
  { value: "reunion", label: "Reunión", color: "bg-sky-50 text-sky-700 border-sky-300" },
  { value: "otro", label: "Otro", color: "bg-ink/5 text-ink/60 border-ink/15" },
];

// ---------- Proyectos y tickets ----------
export const PROJECT_STATUSES: Option[] = [
  { value: "planeacion", label: "Planeación", color: "bg-ink/5 text-ink/60 border-ink/15" },
  { value: "diseno", label: "Diseño", color: "bg-pink-50 text-pink-700 border-pink-300" },
  { value: "desarrollo", label: "Desarrollo", color: "bg-amber-50 text-amber-700 border-amber-300" },
  { value: "revision", label: "Revisión del cliente", color: "bg-violet-50 text-violet-700 border-violet-300" },
  { value: "publicado", label: "Publicado", color: "bg-emerald-50 text-emerald-700 border-emerald-300" },
  { value: "pausado", label: "Pausado", color: "bg-ink/5 text-ink/40 border-ink/15" },
];

export const PROJECT_KINDS: Option[] = [
  { value: "web", label: "Sitio web", color: "" },
  { value: "landing", label: "Landing page", color: "" },
  { value: "tienda", label: "Tienda en línea", color: "" },
  { value: "app", label: "App / sistema", color: "" },
  { value: "otro", label: "Otro", color: "" },
];

export const TICKET_STATUSES: Option[] = [
  { value: "abierto", label: "Abierto", color: "bg-red-50 text-red-700 border-red-300" },
  { value: "en_progreso", label: "En progreso", color: "bg-amber-50 text-amber-700 border-amber-300" },
  { value: "esperando_cliente", label: "Esperando al cliente", color: "bg-violet-50 text-violet-700 border-violet-300" },
  { value: "resuelto", label: "Resuelto", color: "bg-emerald-50 text-emerald-700 border-emerald-300" },
];

export const TICKET_KINDS: Option[] = [
  { value: "cambio", label: "Cambio", color: "" },
  { value: "falla", label: "Falla", color: "" },
  { value: "contenido", label: "Contenido", color: "" },
  { value: "otro", label: "Otro", color: "" },
];

// ---------- Fotoshoots ----------
export const GALLERY_STATUSES: Option[] = [
  { value: "borrador", label: "Borrador (solo equipo)", color: "bg-ink/5 text-ink/60 border-ink/15" },
  { value: "publicada", label: "Esperando al cliente", color: "bg-azul/10 text-azul border-azul/30" },
  { value: "cambios", label: "Pidió cambios", color: "bg-amber-50 text-amber-700 border-amber-300" },
  { value: "aprobada", label: "Aprobada", color: "bg-emerald-50 text-emerald-700 border-emerald-300" },
];

export function fileSize(bytes?: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
