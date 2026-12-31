"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getUrl } from "aws-amplify/storage";
import { Download, ExternalLink, FileIcon, Film, Link2 } from "lucide-react";
import { adminClient, errorMessage, listAll, listClients, type Client } from "@/lib/admin/client";
import { formatDate, toISODate } from "@/lib/admin/constants";
import { useSession } from "@/lib/admin/session";
import { Card, Empty, PageHeader, inputClass } from "@/components/admin/ui";

const PER_CLIENT = 12;

/**
 * De las tareas aprobadas solo se pide lo que aquí se muestra. Las notas, el brief
 * y el responsable no se piden: esas tareas solo las ve quien las hizo (canSeeTask).
 */
const MATERIAL_FIELDS = [
  "id",
  "title",
  "clientId",
  "completedAt",
  "updatedAt",
  "deliveryLink",
  "deliveryPaths",
] as const;

type Kind = "imagen" | "video" | "archivo" | "link";

type Material = {
  key: string;
  kind: Kind;
  /** Ruta en S3, o la dirección si es un link. */
  target: string;
  name: string;
  taskTitle: string;
  clientId: string;
  /** Día en que se aprobó. */
  day: string;
};

const KINDS: { value: Kind; label: string }[] = [
  { value: "imagen", label: "Imágenes" },
  { value: "video", label: "Videos" },
  { value: "archivo", label: "Otros archivos" },
  { value: "link", label: "Links" },
];

function kindOf(path: string): Kind {
  if (/\.(jpe?g|png|webp|gif|heic|avif|svg)$/i.test(path)) return "imagen";
  if (/\.(mp4|mov|webm|m4v|avi|mkv)$/i.test(path)) return "video";
  return "archivo";
}

/** Nombre original del archivo, sin la marca de tiempo que se le pone al subirlo. */
function fileName(path: string): string {
  return path.split("/").pop()?.replace(/^\d+-/, "") || path;
}

function encodeName(name: string): string {
  return encodeURIComponent(name).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}

function siteOf(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./, "");
  } catch {
    return link;
  }
}

/** Minúsculas y sin acentos, para buscar. */
function plain(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Archivos y links de las tareas aprobadas, por cliente, para que los use todo el equipo. */
export default function MaterialesPage() {
  const session = useSession();
  const [materials, setMaterials] = useState<Material[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [clientId, setClientId] = useState("todos");
  const [kind, setKind] = useState("todos");
  /** Clientes de los que se pidió ver todo. */
  const [expanded, setExpanded] = useState<string[]>([]);

  const load = useCallback(async () => {
    try {
      const [tasks, c] = await Promise.all([
        listAll((nextToken) =>
          adminClient.models.Task.list({
            filter: { status: { eq: "completada" } },
            selectionSet: MATERIAL_FIELDS,
            nextToken,
          })
        ),
        listClients(session.isAdmin),
      ]);
      const known = new Set(c.map((x) => x.id));
      const sorted = [...tasks].sort((a, b) =>
        (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt)
      );
      setMaterials(
        sorted.flatMap((t) => {
          const base = {
            taskTitle: t.title,
            // Si el cliente ya se borró, su material queda en "Interno / sin cliente"
            clientId: t.clientId && known.has(t.clientId) ? t.clientId : "",
            day: toISODate(new Date(t.completedAt ?? t.updatedAt)),
          };
          const list: Material[] = (t.deliveryPaths ?? [])
            .filter((p): p is string => !!p)
            .map((p) => ({ ...base, key: p, kind: kindOf(p), target: p, name: fileName(p) }));
          if (t.deliveryLink) {
            list.push({
              ...base,
              key: `${t.id}-link`,
              kind: "link",
              target: t.deliveryLink,
              name: siteOf(t.deliveryLink),
            });
          }
          return list;
        })
      );
      setClients(c);
    } catch (err) {
      console.error(err);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const groups = useMemo(() => {
    const words = plain(search).split(/\s+/).filter(Boolean);
    const found = materials.filter((m) => {
      if (clientId !== "todos" && m.clientId !== clientId) return false;
      if (kind !== "todos" && m.kind !== kind) return false;
      const text = plain(`${m.name} ${m.taskTitle}`);
      return words.every((w) => text.includes(w));
    });
    // listClients ya viene en orden alfabético; lo interno va al final
    return [...clients.map((c) => ({ id: c.id, name: c.name })), { id: "", name: "Interno / sin cliente" }]
      .map((c) => ({ ...c, items: found.filter((m) => m.clientId === c.id) }))
      .filter((c) => c.items.length > 0);
  }, [materials, clients, search, clientId, kind]);

  return (
    <>
      <PageHeader
        title="Materiales"
        subtitle="Archivos y links de las tareas aprobadas, listos para que los use todo el equipo."
      />

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <input
          type="search"
          aria-label="Buscar material"
          placeholder="Buscar por archivo o tarea..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={inputClass}
        />
        <select
          aria-label="Cliente"
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
          className={inputClass}
        >
          <option value="todos">Todos los clientes</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
          <option value="">Interno / sin cliente</option>
        </select>
        <select
          aria-label="Tipo de material"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          className={inputClass}
        >
          <option value="todos">Todo el material</option>
          {KINDS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <Empty>Cargando materiales...</Empty>
      ) : failed ? (
        <Empty>No se pudieron cargar los materiales. Recarga la página.</Empty>
      ) : groups.length === 0 ? (
        <Empty>
          {materials.length === 0
            ? "Aún no hay materiales. Aparecen aquí cuando se aprueba una tarea con archivos o link."
            : "Ningún material coincide con los filtros."}
        </Empty>
      ) : (
        <div className="mt-6 space-y-6">
          {groups.map((g) => {
            const all = expanded.includes(g.id);
            const shown = all ? g.items : g.items.slice(0, PER_CLIENT);
            return (
              <Card key={g.id || "interno"}>
                <h2 className="font-display text-lg font-bold text-ink">
                  {g.name}{" "}
                  <span className="font-mono text-xs font-normal text-ink/40">{g.items.length}</span>
                </h2>
                <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                  {shown.map((m) => (
                    <MaterialTile key={m.key} material={m} />
                  ))}
                </ul>
                {g.items.length > PER_CLIENT && (
                  <button
                    onClick={() => setExpanded(all ? expanded.filter((id) => id !== g.id) : [...expanded, g.id])}
                    className="mt-4 text-xs text-azul hover:underline"
                  >
                    {all ? "Ver menos" : `Ver los ${g.items.length}`}
                  </button>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}

function MaterialTile({ material: m }: { material: Material }) {
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (m.kind !== "imagen") return;
    let cancelled = false;
    getUrl({ path: m.target })
      .then(({ url }) => {
        if (!cancelled) setPreview(url.toString());
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [m.kind, m.target]);

  // El link de descarga se pide al momento, porque los de S3 caducan
  async function download() {
    setBusy(true);
    try {
      const { url } = await getUrl({
        path: m.target,
        // Codificado, porque S3 rechaza nombres con emojis o ciertos acentos
        options: { contentDisposition: `attachment; filename*=UTF-8''${encodeName(m.name)}` },
      });
      const a = document.createElement("a");
      a.href = url.toString();
      a.click();
    } catch (err) {
      alert("No se pudo descargar: " + errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const Icon = m.kind === "link" ? Link2 : m.kind === "video" ? Film : FileIcon;
  const actionClass = "mt-2 flex items-center gap-1 text-xs text-azul hover:underline disabled:opacity-50";

  return (
    <li className="min-w-0">
      <div className="flex aspect-square items-center justify-center overflow-hidden rounded-sm border border-ink/10 bg-paper text-ink/40">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={preview}
            alt={m.name}
            loading="lazy"
            onError={() => setPreview("")} // ej. HEIC, que casi ningún navegador muestra
            className="h-full w-full object-contain"
          />
        ) : (
          <Icon size={28} />
        )}
      </div>
      <p className="mt-2 truncate text-sm font-medium text-ink" title={m.name}>
        {m.name}
      </p>
      <p className="truncate text-xs text-ink/50" title={m.taskTitle}>
        {m.taskTitle}
      </p>
      <p className="text-xs text-ink/40">{formatDate(m.day)}</p>
      {m.kind === "link" ? (
        <a href={m.target} target="_blank" rel="noreferrer" className={actionClass}>
          <ExternalLink size={13} /> Abrir link
        </a>
      ) : (
        <button onClick={download} disabled={busy} className={actionClass}>
          <Download size={13} /> {busy ? "Preparando..." : "Descargar"}
        </button>
      )}
    </li>
  );
}
