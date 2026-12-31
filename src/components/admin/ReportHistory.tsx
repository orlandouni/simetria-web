"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getUrl, remove, uploadData } from "aws-amplify/storage";
import { BarChart3, FileText, Trash2, Upload } from "lucide-react";
import {
  adminClient,
  errorMessage,
  listAll,
  type Client,
  type MonthlyReport,
  type ReportFile,
} from "@/lib/admin/client";
import { fileSize, formatDate, monthKey, monthLabel } from "@/lib/admin/constants";
import { filterReports, reportYears } from "@/lib/reports";
import { canEditReports, useSession } from "@/lib/admin/session";
import { Button, Card, Empty, Field, Modal, inputClass } from "@/components/admin/ui";

const MAX_MB = 50;

type Item = { id: string; month: string; title: string; file?: ReportFile; report?: MonthlyReport };

function toItems(reports: MonthlyReport[], files: ReportFile[]): Item[] {
  return [
    ...files.map((f) => ({ id: f.id, month: f.month, title: f.title, file: f })),
    ...reports.map((r) => ({ id: r.id, month: r.month, title: "Capturado en el panel", report: r })),
  ].sort((a, b) => b.month.localeCompare(a.month));
}

async function openFile(path: string) {
  // La pestaña se abre antes de pedir el link para que el navegador no la bloquee
  const tab = window.open("", "_blank");
  try {
    const { url } = await getUrl({ path, options: { expiresIn: 3600, validateObjectExistence: true } });
    if (tab) tab.location.href = url.toString();
    else window.location.href = url.toString();
  } catch (err) {
    tab?.close();
    alert("No se pudo abrir el PDF: " + errorMessage(err));
  }
}

/** Historial de un cliente: los PDF subidos y los reportes capturados, por mes. */
export function ReportHistory({
  client,
  reports,
  onOpenReport,
}: {
  client: Client;
  reports: MonthlyReport[];
  onOpenReport: (month: string) => void;
}) {
  const canEdit = canEditReports(useSession());
  const [files, setFiles] = useState<ReportFile[] | null>(null);
  const [search, setSearch] = useState("");
  const [year, setYear] = useState("");
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    setFiles(
      await listAll((nextToken) =>
        adminClient.models.ReportFile.list({ filter: { clientId: { eq: client.id } }, nextToken })
      )
    );
  }, [client.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function toggleVisible(f: ReportFile) {
    const { errors } = await adminClient.models.ReportFile.update({
      id: f.id,
      visibleToClient: f.visibleToClient === false,
    });
    if (errors) alert("Error al guardar: " + errorMessage(errors));
    else await load();
  }

  async function handleDelete(f: ReportFile) {
    if (!confirm(`¿Eliminar "${f.title}" de ${monthLabel(f.month)}? También deja de verlo el cliente.`)) return;
    const { errors } = await adminClient.models.ReportFile.delete({ id: f.id });
    if (errors) {
      alert("Error al eliminar: " + errorMessage(errors));
      return;
    }
    await remove({ path: f.path }).catch(() => {});
    await load();
  }

  const items = toItems(reports, files ?? []);
  const shown = filterReports(items, search, year);

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          aria-label="Buscar reporte"
          placeholder="Buscar por mes o título"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={`${inputClass} mt-0 max-w-sm`}
        />
        <div className="w-44">
          <select
            aria-label="Año"
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className={`${inputClass} mt-0`}
          >
            <option value="">Todos los años</option>
            {reportYears(items).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        {canEdit && (
          <Button onClick={() => setUploading(true)}>
            <span className="flex items-center gap-1">
              <Upload size={14} /> Subir PDF
            </span>
          </Button>
        )}
      </div>

      {!files ? (
        <Empty>Cargando reportes...</Empty>
      ) : shown.length === 0 ? (
        <Empty>
          {items.length === 0
            ? `${client.name} todavía no tiene reportes.${canEdit ? " Sube un PDF o captura el mes." : ""}`
            : "Ningún reporte coincide con la búsqueda."}
        </Empty>
      ) : (
        <div className="mt-4 divide-y divide-ink/10 rounded-sm border border-ink/10 bg-card">
          {shown.map(({ id, month, title, file, report }) => {
            const visible = file ? file.visibleToClient !== false : !!report?.visibleToClient;
            return (
              <div key={id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                {file ? (
                  <FileText size={18} className="shrink-0 text-azul" />
                ) : (
                  <BarChart3 size={18} className="shrink-0 text-ink/40" />
                )}
                <button
                  onClick={() => (file ? openFile(file.path) : onOpenReport(month))}
                  className="min-w-0 flex-1 text-left hover:underline"
                >
                  <span className="block font-medium text-ink">{monthLabel(month)}</span>
                  <span className="block break-words text-xs text-ink/50">
                    {title}
                    {file
                      ? ` · PDF ${fileSize(file.size)} · subido el ${formatDate(file.createdAt)}${
                          file.uploadedBy ? ` por ${file.uploadedBy}` : ""
                        }`
                      : ""}
                  </span>
                </button>
                <span className={`text-xs ${visible ? "text-emerald-700" : "text-ink/50"}`}>
                  {visible ? "Lo ve el cliente" : "Solo equipo"}
                </span>
                {file && canEdit && (
                  <>
                    <button onClick={() => toggleVisible(file)} className="text-xs text-azul hover:underline">
                      {visible ? "Ocultar" : "Mostrar"}
                    </button>
                    <button
                      onClick={() => handleDelete(file)}
                      aria-label={`Eliminar ${title}`}
                      className="rounded p-1.5 text-ink/40 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 size={15} />
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {uploading && (
        <UploadModal
          clients={[client]}
          onClose={() => setUploading(false)}
          onDone={() => {
            setUploading(false);
            load();
          }}
        />
      )}
    </div>
  );
}

/** Pantalla inicial de Reportes: una sección por cliente con sus últimos reportes. */
export function ReportsByClient({ clients, onOpen }: { clients: Client[]; onOpen: (clientId: string) => void }) {
  const canEdit = canEditReports(useSession());
  const [reports, setReports] = useState<MonthlyReport[]>([]);
  const [files, setFiles] = useState<ReportFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    const [r, f] = await Promise.all([
      listAll((nextToken) => adminClient.models.MonthlyReport.list({ nextToken })),
      listAll((nextToken) => adminClient.models.ReportFile.list({ nextToken })),
    ]);
    setReports(r);
    setFiles(f);
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const byClient = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const it of toItems(reports, files)) {
      const clientId = (it.file ?? it.report)!.clientId;
      map.set(clientId, [...(map.get(clientId) ?? []), it]);
    }
    return map;
  }, [reports, files]);

  const shown = clients.filter((c) => c.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          aria-label="Buscar cliente"
          placeholder="Buscar cliente"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={`${inputClass} mt-0 max-w-sm`}
        />
        {canEdit && (
          <Button onClick={() => setUploading(true)} disabled={clients.length === 0}>
            <span className="flex items-center gap-1">
              <Upload size={14} /> Subir PDF
            </span>
          </Button>
        )}
      </div>
      {loading ? (
        <Empty>Cargando reportes...</Empty>
      ) : shown.length === 0 ? (
        <Empty>{clients.length === 0 ? "Todavía no hay clientes." : "Ningún cliente coincide con la búsqueda."}</Empty>
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((c) => {
            const items = byClient.get(c.id) ?? [];
            return (
              <Card key={c.id} className="flex flex-col">
                <h3 className="font-display text-lg font-bold text-ink">{c.name}</h3>
                <p className="text-xs text-ink/50">
                  {items.length === 0
                    ? "Sin reportes todavía"
                    : `${items.length} ${items.length === 1 ? "reporte" : "reportes"}`}
                </p>
                <ul className="mt-3 flex-1 space-y-1 text-sm text-ink/80">
                  {items.slice(0, 3).map((it) => (
                    <li key={it.id} className="truncate">
                      {monthLabel(it.month)} <span className="text-ink/50">· {it.title}</span>
                    </li>
                  ))}
                </ul>
                <button onClick={() => onOpen(c.id)} className="mt-3 self-start text-sm text-azul hover:underline">
                  Ver historial
                </button>
              </Card>
            );
          })}
        </div>
      )}
      {uploading && (
        <UploadModal
          clients={clients}
          onClose={() => setUploading(false)}
          onDone={() => {
            setUploading(false);
            load();
          }}
        />
      )}
    </div>
  );
}

function UploadModal({
  clients,
  onClose,
  onDone,
}: {
  clients: Client[];
  onClose: () => void;
  onDone: () => void;
}) {
  const session = useSession();
  const now = new Date();
  // Por defecto el mes pasado, que es el que normalmente se reporta
  const [year, month] = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1)).split("-");
  const [clientId, setClientId] = useState(clients.length === 1 ? clients[0].id : "");
  const [y, setY] = useState(year);
  const [m, setM] = useState(month);
  const [title, setTitle] = useState("");
  const [visible, setVisible] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const years = Array.from({ length: 8 }, (_, i) => String(now.getFullYear() - i));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !clientId) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      alert("El reporte tiene que ser un archivo PDF.");
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      alert(`El PDF pesa más de ${MAX_MB} MB. Comprímelo e intenta de nuevo.`);
      return;
    }
    setSaving(true);
    const path = `reportes/${clientId}/${y}-${m}/${Date.now()}.pdf`;
    let uploaded = false;
    try {
      await uploadData({ path, data: file, options: { contentType: "application/pdf" } }).result;
      uploaded = true;
      const { errors } = await adminClient.models.ReportFile.create({
        clientId,
        month: `${y}-${m}`,
        title: title.trim() || file.name.replace(/\.pdf$/i, ""),
        path,
        fileName: file.name,
        size: file.size,
        uploadedBy: session.memberName || session.email,
        visibleToClient: visible,
      });
      if (errors) throw errors;
      onDone();
    } catch (err) {
      // Si no se guardó el registro, no dejar el archivo suelto
      if (uploaded) await remove({ path }).catch(() => {});
      alert("No se pudo subir: " + errorMessage(err));
      setSaving(false);
    }
  }

  return (
    <Modal title="Subir reporte en PDF" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Cliente">
          <select
            required
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            disabled={clients.length === 1}
            className={inputClass}
          >
            <option value="" disabled>
              Selecciona un cliente
            </option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Mes del reporte">
            <select value={m} onChange={(e) => setM(e.target.value)} className={inputClass}>
              {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")).map((v) => (
                <option key={v} value={v}>
                  {monthLabel(`2026-${v}`).split(" ")[0]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Año">
            <select value={y} onChange={(e) => setY(e.target.value)} className={inputClass}>
              {years.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Archivo PDF">
          <input
            required
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className={inputClass}
          />
        </Field>
        <Field label="Título (opcional)">
          <input
            value={title}
            placeholder="Si lo dejas vacío se usa el nombre del archivo"
            onChange={(e) => setTitle(e.target.value)}
            className={inputClass}
          />
        </Field>
        <label className="flex items-center gap-2 text-sm text-ink/80">
          <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
          El cliente lo puede ver en su portal
        </label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving || !file || !clientId}>
            {saving ? "Subiendo..." : "Subir reporte"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
