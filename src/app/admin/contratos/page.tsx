"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getUrl, remove, uploadData } from "aws-amplify/storage";
import { ArrowLeft, Download, Mail, PenLine, Plus, Printer, Upload } from "lucide-react";
import {
  adminClient,
  errorMessage,
  listAll,
  listClients,
  type Client,
  type Contract,
  type ContractTemplate,
  type Lead,
  type Quote,
  type ServicePackage,
} from "@/lib/admin/client";
import { QUOTE_STATUSES, findOption, formatDate, labelOf, money, toISODate } from "@/lib/admin/constants";
import {
  CONTRACT_STATUSES,
  CONTRACT_VARS,
  DEFAULT_CONTRACT,
  contractValues,
  fillTemplate,
  nextContractNumber,
  safeFileName,
} from "@/lib/admin/contracts";
import ContractDocument from "@/components/ContractDocument";
import SignatureModal from "@/components/SignatureModal";
import { useSession } from "@/lib/admin/session";
import { Badge, Button, Card, Empty, Field, Modal, PageHeader, inputClass } from "@/components/admin/ui";

const FILE_TYPES = ".pdf,.doc,.docx,image/*";

type Data = {
  contracts: Contract[];
  templates: ContractTemplate[];
  clients: Client[];
  quotes: Quote[];
  packages: ServicePackage[];
  leads: Lead[];
};

async function uploadContractFile(clientId: string, file: File): Promise<string> {
  const { path } = await uploadData({
    path: `contratos/${clientId}/${Date.now()}-${safeFileName(file.name)}`,
    data: file,
    options: { contentType: file.type || undefined },
  }).result;
  return path;
}

async function openFile(path: string) {
  try {
    const { url } = await getUrl({ path });
    window.open(url.toString(), "_blank");
  } catch (err) {
    alert("No se pudo abrir el archivo: " + errorMessage(err));
  }
}

/** Cotizaciones del cliente, también las que se hicieron cuando todavía era lead. */
function quotesOf(clientId: string, data: Data): Quote[] {
  const leadIds = new Set(data.leads.filter((l) => l.clientId === clientId).map((l) => l.id));
  return data.quotes.filter((q) => q.clientId === clientId || (q.leadId && leadIds.has(q.leadId)));
}

function fill(contract: Contract, data: Data) {
  const client = data.clients.find((c) => c.id === contract.clientId);
  const quote = data.quotes.find((q) => q.id === contract.quoteId);
  const packages = data.packages.filter((p) => (contract.packageIds ?? []).includes(p.id));
  const filled = fillTemplate(contract.template ?? "", contractValues(contract, client, quote, packages));
  // Si borraron la cotización o un paquete, los precios saldrían de otro lado sin avisar
  const lostSource =
    (!!contract.quoteId && !quote) || packages.length < (contract.packageIds ?? []).filter(Boolean).length;
  return { ...filled, lostSource, signerName: client?.contactName || client?.legalName || client?.name || "" };
}

/** Al quedar firmado, ofrece pasar la fecha de fin a la ficha del cliente (avisos de renovación). */
async function offerRenewalDate(contract: Contract, client?: Client) {
  if (!contract.endDate || !client || client.contractEndDate === contract.endDate) return;
  if (!confirm(`¿Poner ${formatDate(contract.endDate)} como fecha de renovación de ${client.name}?`)) return;
  const { errors } = await adminClient.models.Client.update({ id: client.id, contractEndDate: contract.endDate });
  if (errors) alert("No se pudo actualizar al cliente: " + errorMessage(errors));
}

export default function ContratosPage() {
  return (
    <Suspense fallback={<Empty>Cargando...</Empty>}>
      <Contratos />
    </Suspense>
  );
}

function Contratos() {
  const router = useRouter();
  const params = useSearchParams();
  const clientFilter = params.get("cliente") ?? "";
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [viewingId, setViewingId] = useState<string | null>(params.get("contrato")); // link de los correos
  const [editing, setEditing] = useState<Contract | "new" | null>(null);
  const [uploading, setUploading] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);

  const load = useCallback(async () => {
    try {
      const [contracts, templates, clients, quotes, packages, leads] = await Promise.all([
        listAll((nextToken) => adminClient.models.Contract.list({ nextToken })),
        listAll((nextToken) => adminClient.models.ContractTemplate.list({ nextToken })),
        listClients(true),
        listAll((nextToken) => adminClient.models.Quote.list({ nextToken })),
        listAll((nextToken) => adminClient.models.ServicePackage.list({ nextToken })),
        listAll((nextToken) => adminClient.models.ContactSubmission.list({ nextToken })),
      ]);
      setData({
        contracts: contracts.sort((a, b) => b.number.localeCompare(a.number)),
        templates: templates.sort((a, b) => a.name.localeCompare(b.name, "es")),
        clients,
        quotes: quotes.sort((a, b) => b.number.localeCompare(a.number)),
        packages: packages.sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name, "es")),
        leads,
      });
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  if (error) return <Empty>No se pudieron cargar los contratos: {error}</Empty>;
  if (!data) return <Empty>Cargando...</Empty>;

  const clientName = (id: string) => data.clients.find((c) => c.id === id)?.name ?? "Cliente eliminado";
  const viewing = data.contracts.find((c) => c.id === viewingId);
  const shown = data.contracts.filter(
    (c) => (!clientFilter || c.clientId === clientFilter) && (!status || c.status === status)
  );

  return (
    <>
      {viewing ? (
        <ContractView
          key={viewing.id}
          contract={viewing}
          data={data}
          onBack={() => setViewingId(null)}
          onEdit={() => setEditing(viewing)}
          onChanged={load}
        />
      ) : (
        <>
          <PageHeader
            title="Contratos"
            subtitle="Se llenan con los datos del cliente y de su cotización o paquetes. El cliente ve su copia en su portal."
            actions={
              <>
                <Button variant="ghost" onClick={() => setShowTemplates(true)}>
                  Formatos
                </Button>
                <Button variant="ghost" onClick={() => setUploading(true)}>
                  <span className="flex items-center gap-1">
                    <Upload size={14} /> Subir contrato
                  </span>
                </Button>
                <Button onClick={() => setEditing("new")}>
                  <span className="flex items-center gap-1">
                    <Plus size={14} /> Nuevo contrato
                  </span>
                </Button>
              </>
            }
          />
          <div className="mt-6 flex flex-wrap gap-3">
            <select
              aria-label="Cliente"
              value={clientFilter}
              onChange={(e) =>
                router.replace(e.target.value ? `/admin/contratos?cliente=${e.target.value}` : "/admin/contratos")
              }
              className={`${inputClass} mt-0 w-auto`}
            >
              <option value="">Todos los clientes</option>
              {data.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Estado"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className={`${inputClass} mt-0 w-auto`}
            >
              <option value="">Todos los estados</option>
              {CONTRACT_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          {shown.length === 0 ? (
            <Empty>
              {data.contracts.length === 0
                ? "Todavía no hay contratos. Crea uno desde el formato o sube un archivo."
                : "Ningún contrato coincide con el filtro."}
            </Empty>
          ) : (
            <div className="mt-4 divide-y divide-ink/10 rounded-sm border border-ink/10 bg-card">
              {shown.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setViewingId(c.id)}
                  className="flex w-full flex-wrap items-center gap-4 px-4 py-3 text-left hover:bg-paper"
                >
                  <span className="w-28 font-mono text-xs text-ink/50">{c.number}</span>
                  <span className="min-w-0 flex-1">
                    <span className="font-medium text-ink">{clientName(c.clientId)}</span>
                    <span className="block text-xs text-ink/50">
                      {c.title} · {formatDate(c.date)}
                      {c.endDate ? ` · hasta ${formatDate(c.endDate)}` : ""}
                      {c.source === "archivo" ? " · archivo" : ""}
                    </span>
                  </span>
                  <Badge option={findOption(CONTRACT_STATUSES, c.status)} />
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {editing && (
        <ContractModal
          contract={editing === "new" ? undefined : editing}
          data={data}
          defaultClient={clientFilter}
          onClose={() => setEditing(null)}
          onSaved={async (id) => {
            setEditing(null);
            await load();
            setViewingId(id);
          }}
        />
      )}
      {uploading && (
        <UploadModal
          data={data}
          defaultClient={clientFilter}
          onClose={() => setUploading(false)}
          onSaved={async (id) => {
            setUploading(false);
            await load();
            setViewingId(id);
          }}
        />
      )}
      {showTemplates && (
        <TemplatesModal templates={data.templates} onClose={() => setShowTemplates(false)} onChanged={load} />
      )}
    </>
  );
}

// ---------------- Ver un contrato ----------------

/** Respuesta de la función del portal; si dice que no se pudo, lanza el motivo. */
function parseResult(raw: unknown) {
  const res = (typeof raw === "string" ? JSON.parse(raw) : raw) as {
    ok: boolean;
    error?: string;
    to?: string;
    linked?: boolean;
  } | null;
  if (!res?.ok) throw new Error(res?.error ?? "Algo salió mal");
  return res;
}

const signedBy = (s?: { name: string; at: string } | null) =>
  s ? `${s.name}, ${new Date(s.at).toLocaleString("es-MX")}` : "pendiente";

function ContractView({
  contract: c,
  data,
  onBack,
  onEdit,
  onChanged,
}: {
  contract: Contract;
  data: Data;
  onBack: () => void;
  onEdit: () => void;
  onChanged: () => Promise<void>;
}) {
  const session = useSession();
  const [busy, setBusy] = useState(false);
  const [signing, setSigning] = useState(false);
  const client = data.clients.find((x) => x.id === c.clientId);
  const isDraft = c.status === "borrador";
  const isFormat = c.source === "formato";
  const waiting = ["enviado", "firma_recibida"].includes(c.status);
  const digital = !!c.clientSignature || !!c.agencySignature;
  const canSign = waiting && !c.agencySignature && (!c.signedPath || digital);
  const filled = useMemo(() => fill(c, data), [c, data]);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    try {
      await work();
      await onChanged();
    } catch (err) {
      alert("Error: " + errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function update(changes: Omit<Parameters<typeof adminClient.models.Contract.update>[0], "id">) {
    const { errors } = await adminClient.models.Contract.update({ id: c.id, ...changes });
    if (errors) throw errors;
  }

  function share() {
    const warnings = isFormat
      ? [
          filled.lostSource && "La cotización o un paquete de este contrato ya no existe: edítalo y elige de nuevo.",
          filled.missing.length > 0 && `Faltan datos: ${filled.missing.join(", ")}.`,
          filled.pending.length > 0 && `Falta decidir: ${filled.pending.join(", ")}.`,
        ].filter(Boolean)
      : [];
    if (
      !confirm(
        `${warnings.length ? warnings.join("\n") + "\n\n" : ""}¿Compartir el contrato con ${client?.name ?? "el cliente"}? Lo verá en su portal${
          isFormat ? " y el texto ya no cambiará solo" : ""
        }. ${client?.email ? `Se le avisará por correo a ${client.email}.` : "No tiene correo en su ficha, así que no se le avisará."}`
      )
    )
      return;
    run(async () => {
      await update({
        status: "enviado",
        sharedAt: new Date().toISOString(),
        ...(isFormat ? { body: filled.text, signerName: filled.signerName } : {}),
      });
      if (client?.email) await notify();
    });
  }

  /** Correo de "tienes un contrato por firmar". Si falla, el contrato ya está compartido. */
  async function notify(sentMessage = false) {
    try {
      const { data: raw, errors } = await adminClient.mutations.notifyContract({ id: c.id });
      if (errors) throw errors;
      const res = parseResult(raw);
      if (!res.linked) {
        alert(
          `El correo salió a ${res.to}, pero este cliente todavía no entra a su portal. Dale acceso en Clientes > Portal del cliente.`
        );
      } else if (sentMessage) alert(`Recordatorio enviado a ${res.to}.`);
    } catch (err) {
      alert("El contrato está en el portal del cliente, pero el correo no salió: " + errorMessage(err));
    }
  }

  function markSigned() {
    if (!c.signedPath && !confirm("No hay copia firmada subida. ¿Marcarlo como firmado de todos modos?")) return;
    run(async () => {
      await update({ status: "firmado", signedAt: c.signedAt ?? new Date().toISOString() });
      await offerRenewalDate(c, client);
    });
  }

  function backToDraft() {
    if (
      !confirm(
        `El cliente dejará de verlo${c.signedPath ? " y se quitarán las firmas que ya tiene, porque el texto puede cambiar" : ""}. ¿Regresar a borrador?`
      )
    )
      return;
    run(async () => {
      await update({ status: "borrador", signedPath: null, signedName: null, signedAt: null, sharedAt: null, clientSignature: null, agencySignature: null });
      if (c.signedPath) await remove({ path: c.signedPath }).catch(console.error);
    });
  }

  function attachSigned(file: File) {
    run(async () => {
      const path = await uploadContractFile(c.clientId, file);
      await update({ status: "firmado", signedPath: path, signedName: file.name, signedAt: new Date().toISOString() });
      if (c.signedPath) await remove({ path: c.signedPath }).catch(console.error);
      await offerRenewalDate(c, client);
    });
  }

  async function handleDelete() {
    const signedWarning = c.clientSignature ? " El cliente ya lo firmó y también perderá su copia." : "";
    if (!confirm(`¿Eliminar el contrato ${c.number} y sus archivos?${signedWarning} No se puede deshacer.`)) return;
    setBusy(true);
    try {
      const { errors } = await adminClient.models.Contract.delete({ id: c.id });
      if (errors) throw errors;
      for (const path of [c.filePath, c.signedPath]) {
        if (path) await remove({ path }).catch(console.error);
      }
      onBack();
      await onChanged();
    } catch (err) {
      alert("Error al eliminar: " + errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button onClick={onBack} className="flex items-center gap-1 text-sm text-ink/60 hover:text-ink">
          <ArrowLeft size={16} /> Contratos
        </button>
        <div className="flex flex-wrap items-center gap-2">
          {isDraft && (
            <>
              {isFormat && (
                <Button variant="ghost" onClick={onEdit}>
                  Editar
                </Button>
              )}
              <Button onClick={share} disabled={busy}>
                Compartir con el cliente
              </Button>
            </>
          )}
          {canSign && (
            <Button onClick={() => setSigning(true)} disabled={busy}>
              <span className="flex items-center gap-1">
                <PenLine size={14} /> Firmar por Simetría
              </span>
            </Button>
          )}
          {waiting && !c.clientSignature && client?.email && (!c.signedPath || digital) && (
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                if (confirm(`¿Mandar otra vez el aviso para firmar a ${client.email}?`)) run(() => notify(true));
              }}
            >
              <span className="flex items-center gap-1">
                <Mail size={14} /> Recordar
              </span>
            </Button>
          )}
          {waiting && !digital && (
            <Button variant="ghost" onClick={markSigned} disabled={busy}>
              Marcar como firmado
            </Button>
          )}
          {!isDraft && !(c.clientSignature && !waiting) && (
            <Button variant="ghost" onClick={backToDraft} disabled={busy}>
              Regresar a borrador
            </Button>
          )}
          {isFormat && (
            <Button variant="ghost" onClick={() => window.print()}>
              <span className="flex items-center gap-1">
                <Printer size={14} /> Descargar PDF
              </span>
            </Button>
          )}
          {!["cancelado", "borrador"].includes(c.status) && (
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => {
                if (
                  confirm(
                    c.clientSignature
                      ? "¿Cancelar este contrato? El cliente lo verá como cancelado y conservará su copia."
                      : "¿Cancelar este contrato? El cliente dejará de verlo."
                  )
                ) {
                  run(() => update({ status: "cancelado" }));
                }
              }}
            >
              Cancelar
            </Button>
          )}
          <Button variant="danger" onClick={handleDelete} disabled={busy}>
            Eliminar
          </Button>
        </div>
      </div>

      <Card className="mt-4 print:hidden">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink">{client?.name ?? "Cliente eliminado"}</h1>
            <p className="text-sm text-ink/60">
              {c.number} · {c.title} · {formatDate(c.date)}
              {c.endDate ? ` · hasta ${formatDate(c.endDate)}` : ""}
            </p>
          </div>
          <Badge option={findOption(CONTRACT_STATUSES, c.status)} />
        </div>
        {c.notes && <p className="mt-3 whitespace-pre-line text-sm text-ink/60">Notas internas: {c.notes}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
          {c.filePath && (
            <button onClick={() => openFile(c.filePath!)} className="flex items-center gap-1 text-azul hover:underline">
              <Download size={14} /> {c.fileName || "Abrir contrato"}
            </button>
          )}
          {c.signedPath && (
            <button onClick={() => openFile(c.signedPath!)} className="flex items-center gap-1 text-azul hover:underline">
              <Download size={14} /> Copia firmada: {c.signedName || "archivo"}
              {c.signedAt ? ` (${new Date(c.signedAt).toLocaleDateString("es-MX")})` : ""}
            </button>
          )}
          {c.status === "firmado" && c.endDate && client && client.contractEndDate !== c.endDate && (
            <button
              onClick={() => run(() => offerRenewalDate(c, client))}
              disabled={busy}
              className="text-azul hover:underline"
            >
              Usar {formatDate(c.endDate)} como fecha de renovación
            </button>
          )}
          {!isDraft && c.status !== "cancelado" && !digital && (
            <label className="flex cursor-pointer items-center gap-1 text-ink/60 hover:text-ink">
              <Upload size={14} /> {c.signedPath ? "Cambiar copia firmada" : "Subir copia firmada"}
              <input
                type="file"
                accept={FILE_TYPES}
                disabled={busy}
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) attachSigned(file);
                }}
              />
            </label>
          )}
        </div>
        {(digital || waiting) && (
          <p className="mt-3 text-xs text-ink/60">
            Firma del cliente: {signedBy(c.clientSignature)} · Firma de Simetría: {signedBy(c.agencySignature)}
          </p>
        )}
        {isDraft && isFormat && (
          <div className="mt-4 space-y-1 rounded-sm bg-paper p-3 text-xs text-ink/60">
            <p>Mientras sea borrador, se actualiza solo si cambias los datos del cliente, su cotización o los paquetes.</p>
            {filled.lostSource && (
              <p className="text-red-600">La cotización o un paquete de este contrato ya no existe. Edítalo y elige de nuevo.</p>
            )}
            {filled.missing.length > 0 && (
              <p className="text-amber-700">Faltan datos (complétalos en Clientes o aquí en Editar): {filled.missing.join(", ")}.</p>
            )}
            {filled.pending.length > 0 && (
              <p className="text-amber-700">Falta decidir en el texto: {filled.pending.join(", ")}.</p>
            )}
          </div>
        )}
      </Card>

      {isFormat && (
        <ContractDocument
          number={c.number}
          body={isDraft ? filled.text : (c.body ?? "")}
          signerName={isDraft ? filled.signerName : c.signerName}
          clientSignature={c.clientSignature}
          agencySignature={c.agencySignature}
          onSignHere={canSign ? { side: "agency", sign: () => setSigning(true) } : undefined}
        />
      )}
      {signing && (
        <SignatureModal
          title={`Firmar ${c.number} por Simetría`}
          defaultName={session.memberName}
          consent={`Revisé el contrato con ${client?.name ?? "el cliente"} y lo firmo electrónicamente en nombre de Simetría.`}
          onClose={() => setSigning(false)}
          onSign={async (name, image) => {
            const { data: raw, errors } = await adminClient.mutations.signContractAgency({
              id: c.id,
              name,
              image,
              version: c.sharedAt ?? "",
            });
            if (errors) throw errors;
            parseResult(raw);
            setSigning(false);
            await onChanged();
          }}
        />
      )}
    </>
  );
}

// ---------------- Crear / editar desde un formato ----------------

function ContractModal({
  contract,
  data,
  defaultClient,
  onClose,
  onSaved,
}: {
  contract?: Contract;
  data: Data;
  defaultClient: string;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  // De dónde salen servicios y precios: "cliente", "paquetes" o el id de una cotización
  const defaultSource = (id: string) => quotesOf(id, data).find((q) => q.status === "aceptada")?.id ?? "cliente";
  const startOf = (id: string) => data.clients.find((c) => c.id === id);

  const [clientId, setClientId] = useState(contract?.clientId ?? defaultClient);
  const [title, setTitle] = useState(contract?.title ?? "Contrato de servicios");
  const [date, setDate] = useState(() => contract?.date ?? toISODate(new Date()));
  const [startDate, setStartDate] = useState(contract ? (contract.startDate ?? "") : (startOf(defaultClient)?.startDate ?? ""));
  const [endDate, setEndDate] = useState(contract ? (contract.endDate ?? "") : (startOf(defaultClient)?.contractEndDate ?? ""));
  const [source, setSource] = useState(
    contract
      ? contract.quoteId || ((contract.packageIds ?? []).length > 0 ? "paquetes" : "cliente")
      : defaultSource(defaultClient)
  );
  const [packageIds, setPackageIds] = useState<string[]>(
    (contract?.packageIds ?? []).filter((id): id is string => !!id && data.packages.some((p) => p.id === id))
  );
  const [template, setTemplate] = useState(contract?.template ?? data.templates[0]?.body ?? DEFAULT_CONTRACT);
  const [notes, setNotes] = useState(contract?.notes ?? "");
  const [saving, setSaving] = useState(false);

  const quotes = quotesOf(clientId, data);
  const packages = data.packages.filter((p) => p.active !== false || packageIds.includes(p.id));

  function pickClient(id: string) {
    setClientId(id);
    setSource(defaultSource(id));
    setStartDate(startOf(id)?.startDate ?? "");
    setEndDate(startOf(id)?.contractEndDate ?? "");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (source === "paquetes" && packageIds.length === 0) {
      alert("Elige al menos un paquete.");
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      alert("La fecha de fin es anterior a la de inicio.");
      return;
    }
    setSaving(true);
    const payload = {
      clientId,
      title: title.trim(),
      date,
      startDate: startDate || null,
      endDate: endDate || null,
      quoteId: source === "cliente" || source === "paquetes" ? null : source,
      packageIds: source === "paquetes" ? packageIds : [],
      template,
      notes: notes.trim() || null,
    };
    try {
      const res = contract
        ? await adminClient.models.Contract.update({ id: contract.id, ...payload })
        : await adminClient.models.Contract.create({
            ...payload,
            number: nextContractNumber(data.contracts),
            source: "formato",
            status: "borrador",
          });
      if (res.errors) throw res.errors;
      if (res.data) onSaved(res.data.id);
    } catch (err) {
      alert("Error al guardar: " + errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal wide title={contract ? `Editar ${contract.number}` : "Nuevo contrato"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <ClientSelect clients={data.clients} value={clientId} onChange={pickClient} />
          <Field label="Título *">
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Servicios y precios" className="sm:col-span-2">
            <select value={source} onChange={(e) => setSource(e.target.value)} className={inputClass}>
              <option value="cliente">Plan y mensualidad del cliente</option>
              <option value="paquetes">Paquetes del catálogo</option>
              {quotes.map((q) => (
                <option key={q.id} value={q.id}>
                  Cotización {q.number} ({labelOf(QUOTE_STATUSES, q.status)})
                </option>
              ))}
              {contract?.quoteId && !quotes.some((q) => q.id === contract.quoteId) && (
                <option value={contract.quoteId}>Cotización eliminada</option>
              )}
            </select>
          </Field>
          {source === "paquetes" && (
            <div className="space-y-2 rounded-sm bg-paper p-3 text-sm sm:col-span-2">
              {packages.length === 0 && <p className="text-ink/50">No hay paquetes en el catálogo.</p>}
              {packages.map((p) => (
                <label key={p.id} className="flex items-center gap-2 text-ink/80">
                  <input
                    type="checkbox"
                    checked={packageIds.includes(p.id)}
                    onChange={(e) =>
                      setPackageIds((prev) => (e.target.checked ? [...prev, p.id] : prev.filter((x) => x !== p.id)))
                    }
                  />
                  {p.name} · {money(p.price)}
                  {p.billing === "mensual" ? " al mes" : ""}
                </label>
              ))}
            </div>
          )}
          <Field label="Fecha del contrato *">
            <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Inicia">
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Termina">
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputClass} />
            </Field>
          </div>
        </div>

        <div>
          <select
            aria-label="Cambiar el texto por otro formato"
            value=""
            onChange={(e) => {
              const next = data.templates.find((t) => t.id === e.target.value)?.body ?? DEFAULT_CONTRACT;
              if (template === next || confirm("Se reemplazará el texto de este contrato. ¿Continuar?")) setTemplate(next);
            }}
            className="mb-2 rounded-sm border border-ink/15 bg-paper px-2 py-1 text-xs"
          >
            <option value="">Usar otro formato...</option>
            {data.templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
            <option value="base">Borrador base</option>
          </select>
          <TemplateText label="Texto de este contrato" value={template} onChange={setTemplate} />
        </div>

        <Field label="Notas internas (el cliente no las ve)">
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Guardando..." : "Guardar y ver"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ClientSelect({
  clients,
  value,
  onChange,
}: {
  clients: Client[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <Field label="Cliente *">
      <select required value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
        <option value="">Elige un cliente</option>
        {clients.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </Field>
  );
}

function TemplateText({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <>
      <Field label={label}>
        <textarea
          required
          rows={14}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputClass} font-mono text-xs leading-relaxed`}
        />
      </Field>
      <details className="mt-2 text-xs text-ink/60">
        <summary className="cursor-pointer">Datos que se llenan solos y cómo dar formato</summary>
        <p className="mt-2">
          Empieza la línea con <code># </code> para el título, <code>## </code> para una cláusula y <code>- </code> para
          una lista. Lo que dejes entre [corchetes] se marca como pendiente.
        </p>
        <ul className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
          {CONTRACT_VARS.map((v) => (
            <li key={v.key}>
              <code className="text-azul">{`{{${v.key}}}`}</code> {v.label}
            </li>
          ))}
        </ul>
      </details>
    </>
  );
}

// ---------------- Subir un contrato en archivo ----------------

function UploadModal({
  data,
  defaultClient,
  onClose,
  onSaved,
}: {
  data: Data;
  defaultClient: string;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const [clientId, setClientId] = useState(defaultClient);
  const [title, setTitle] = useState("Contrato de servicios");
  const [date, setDate] = useState(() => toISODate(new Date()));
  const [endDate, setEndDate] = useState("");
  const [status, setStatus] = useState("borrador");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setSaving(true);
    try {
      const filePath = await uploadContractFile(clientId, file);
      const now = new Date().toISOString();
      const res = await adminClient.models.Contract.create({
        clientId,
        number: nextContractNumber(data.contracts),
        title: title.trim(),
        source: "archivo",
        status,
        date,
        endDate: endDate || null,
        filePath,
        fileName: file.name,
        sharedAt: status === "borrador" ? null : now,
        signedAt: status === "firmado" ? now : null,
      });
      if (res.errors || !res.data) {
        await remove({ path: filePath }).catch(console.error);
        throw res.errors ?? new Error("No se guardó el contrato");
      }
      if (status === "firmado") {
        await offerRenewalDate(res.data, data.clients.find((c) => c.id === clientId));
      }
      onSaved(res.data.id);
    } catch (err) {
      alert("No se pudo subir: " + errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Subir contrato" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <ClientSelect clients={data.clients} value={clientId} onChange={setClientId} />
        <Field label="Título *">
          <input required value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Archivo (PDF, Word o imagen) *">
          <input
            required
            type="file"
            accept={FILE_TYPES}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className={inputClass}
          />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Fecha del contrato *">
            <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Termina">
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputClass} />
          </Field>
        </div>
        <Field label="¿Qué hacer con él?">
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass}>
            <option value="borrador">Guardarlo sin compartir</option>
            <option value="enviado">Compartirlo para que el cliente lo firme</option>
            <option value="firmado">Ya está firmado: el cliente ve su copia</option>
          </select>
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving || !file}>
            {saving ? "Subiendo..." : "Subir"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------- Formatos ----------------

function TemplatesModal({
  templates,
  onClose,
  onChanged,
}: {
  templates: ContractTemplate[];
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<{ id?: string; name: string; body: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    const payload = { name: editing.name.trim(), body: editing.body };
    try {
      const { errors } = editing.id
        ? await adminClient.models.ContractTemplate.update({ id: editing.id, ...payload })
        : await adminClient.models.ContractTemplate.create(payload);
      if (errors) throw errors;
      await onChanged();
      setEditing(null);
    } catch (err) {
      alert("Error al guardar: " + errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(t: ContractTemplate) {
    if (!confirm(`¿Eliminar el formato "${t.name}"? Los contratos ya creados no cambian.`)) return;
    const { errors } = await adminClient.models.ContractTemplate.delete({ id: t.id });
    if (errors) alert("Error al eliminar: " + errorMessage(errors));
    await onChanged();
  }

  if (editing) {
    return (
      <Modal wide title={editing.id ? "Editar formato" : "Nuevo formato"} onClose={onClose}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Field label="Nombre *">
            <input
              required
              value={editing.name}
              placeholder="Ej. Redes sociales mensual"
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              className={inputClass}
            />
          </Field>
          <TemplateText label="Texto" value={editing.body} onChange={(body) => setEditing({ ...editing, body })} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
              Regresar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Guardando..." : "Guardar formato"}
            </Button>
          </div>
        </form>
      </Modal>
    );
  }

  return (
    <Modal title="Formatos de contrato" onClose={onClose}>
      <p className="text-sm text-ink/60">
        Escribe aquí una vez los datos de la agencia y tus cláusulas; cada contrato nuevo parte de este texto. Los
        contratos ya creados no cambian.
      </p>
      {templates.length === 0 ? (
        <p className="mt-4 rounded-sm bg-paper p-3 text-sm text-ink/70">
          Todavía no guardas un formato, así que se usa un borrador base. Revísalo con un abogado antes de firmar.
        </p>
      ) : (
        <div className="mt-4 divide-y divide-ink/10 rounded-sm border border-ink/10">
          {templates.map((t) => (
            <div key={t.id} className="flex items-center gap-2 px-3 py-2 text-sm">
              <span className="flex-1 text-ink">{t.name}</span>
              <Button variant="ghost" className="px-3 py-1" onClick={() => setEditing({ id: t.id, name: t.name, body: t.body })}>
                Editar
              </Button>
              <Button variant="danger" className="px-3 py-1" onClick={() => handleDelete(t)}>
                Eliminar
              </Button>
            </div>
          ))}
        </div>
      )}
      <div className="mt-4 flex justify-end">
        <Button onClick={() => setEditing({ name: "", body: DEFAULT_CONTRACT })}>Nuevo formato desde el borrador base</Button>
      </div>
    </Modal>
  );
}
