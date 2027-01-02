"use client";

import { useCallback, useEffect, useState } from "react";
import { uploadData } from "aws-amplify/storage";
import { ArrowLeft, CheckCircle2, Download, ExternalLink, Heart, MessageSquare, Upload, X } from "lucide-react";
import { adminClient, errorMessage } from "@/lib/admin/client";
import {
  GALLERY_STATUSES,
  NETWORKS,
  PAYMENT_STATUSES,
  PROJECT_STATUSES,
  TICKET_STATUSES,
  findOption,
  formatDate,
  labelOf,
  money,
} from "@/lib/admin/constants";
import PortalContracts, { type PortalContract } from "@/components/portal/PortalContracts";
import { Badge, Button, Card, Empty, Field, Modal, inputClass } from "@/components/admin/ui";
import PortalReports, { type PortalActivityReport, type PortalReport, type PortalReportFile } from "@/components/PortalReports";

type PortalPost = {
  id: string;
  date: string;
  time?: string | null;
  network: string;
  format?: string | null;
  title: string;
  copy?: string | null;
  hashtags?: string | null;
  status: string;
  clientApproval?: string | null;
  clientComment?: string | null;
  images?: string[];
};
type PortalPayment = {
  id: string;
  concept: string;
  amount: number;
  dueDate: string;
  status: string;
  paidDate?: string | null;
  hasReceipt: boolean;
};
type PortalProject = {
  id: string;
  name: string;
  kind?: string | null;
  status: string;
  progress?: number | null;
  dueDate?: string | null;
  url?: string | null;
  stagingUrl?: string | null;
};
type PortalTicket = {
  id: string;
  title: string;
  description?: string | null;
  status: string;
  createdAt: string;
  comments: { author: string; fromClient?: boolean | null; text: string; at: string }[];
};
type PortalGallerySummary = {
  id: string;
  title: string;
  shootDate?: string | null;
  status: string;
  count: number;
  selectedCount: number;
  cover?: string | null;
};
type PortalPhoto = {
  path: string;
  name: string;
  size?: number | null;
  selected: boolean;
  comment?: string | null;
  preview?: string | null;
  download?: string | null;
  light?: boolean; // solo versión ligera; la original está en Drive
};
type PortalGallery = {
  id: string;
  title: string;
  shootDate?: string | null;
  description?: string | null;
  status: string;
  maxSelections?: number | null;
  downloadLink?: string | null;
  clientComment?: string | null;
  photos: PortalPhoto[];
};
type PortalData = {
  linked: boolean;
  client?: { name: string; contactName?: string | null; plan?: string | null };
  toApprove?: PortalPost[];
  upcoming?: PortalPost[];
  payments?: PortalPayment[];
  projects?: PortalProject[];
  tickets?: PortalTicket[];
  galleries?: PortalGallerySummary[];
  reports?: PortalReport[];
  reportFiles?: PortalReportFile[];
  activityReports?: PortalActivityReport[];
  contracts?: PortalContract[];
  paymentInfo?: string;
};

type Tab = "aprobar" | "calendario" | "fotos" | "reportes" | "pagos" | "contratos" | "proyectos" | "soporte";

function parse<T>(value: unknown): T {
  return (typeof value === "string" ? JSON.parse(value) : value) as T;
}

async function action(args: { action: string; id?: string; text?: string; extra?: string }) {
  const { data, errors } = await adminClient.mutations.portalAction(args);
  if (errors) throw errors;
  const res = parse<{ ok: boolean; error?: string }>(data);
  if (res && res.ok === false) throw new Error(res.error ?? "Algo salió mal");
}

export default function PortalPage() {
  const [data, setData] = useState<PortalData | null>(null);
  const [error, setError] = useState("");
  // Los correos de contratos llegan con ?contrato=<id>
  const [contractId] = useState(() =>
    typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("contrato")
  );
  const [tab, setTab] = useState<Tab>(contractId ? "contratos" : "aprobar");

  const load = useCallback(async () => {
    try {
      const { data: raw, errors } = await adminClient.queries.portalData();
      if (errors) throw errors;
      setData(parse<PortalData>(raw));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  if (error) {
    return (
      <Empty>
        No pudimos cargar tu portal. Si eres parte del equipo de Simetría entra por /admin. Detalle: {error}
      </Empty>
    );
  }
  if (!data) return <Empty>Cargando tu portal...</Empty>;
  if (!data.linked) return <LinkAccount onLinked={load} />;

  const pendingPay = (data.payments ?? []).filter((p) => p.status === "pendiente" || p.status === "vencido");
  const openTickets = (data.tickets ?? []).filter((t) => t.status !== "resuelto");
  const galleriesPending = (data.galleries ?? []).filter((g) => g.status === "publicada").length;

  const contractsPending = (data.contracts ?? []).filter((c) => c.status === "enviado").length;

  const tabs: [Tab, string][] = [
    ["aprobar", `Por aprobar (${data.toApprove?.length ?? 0})`],
    ["calendario", "Próximas publicaciones"],
    ...((data.galleries?.length ?? 0) > 0
      ? ([["fotos", `Fotos${galleriesPending ? ` (${galleriesPending})` : ""}`]] as [Tab, string][])
      : []),
    ["reportes", "Reportes"],
    ["pagos", `Pagos${pendingPay.length ? ` (${pendingPay.length})` : ""}`],
    ...((data.contracts?.length ?? 0) > 0
      ? ([["contratos", `Contratos${contractsPending ? ` (${contractsPending})` : ""}`]] as [Tab, string][])
      : []),
    ...((data.projects?.length ?? 0) > 0 ? ([["proyectos", "Proyectos"]] as [Tab, string][]) : []),
    ["soporte", `Soporte${openTickets.length ? ` (${openTickets.length})` : ""}`],
  ];

  return (
    <>
      <h1 className="font-display text-3xl font-bold tracking-tight text-ink print:hidden">
        Hola{data.client?.contactName ? `, ${data.client.contactName.split(" ")[0]}` : ""}
      </h1>
      <p className="mt-1 text-sm text-ink/60 print:hidden">
        {data.client?.name}
        {data.client?.plan ? ` · ${data.client.plan}` : ""}
      </p>

      <div className="mt-6 flex flex-wrap gap-2 print:hidden">
        {tabs.map(([v, label]) => (
          <button
            key={v}
            onClick={() => setTab(v)}
            className={`rounded-full border px-4 py-1.5 text-sm ${
              tab === v ? "border-azul bg-azul text-paper" : "border-ink/15 bg-card text-ink/70"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === "aprobar" && <ToApprove posts={data.toApprove ?? []} onDone={load} />}
        {tab === "calendario" && <Upcoming posts={data.upcoming ?? []} />}
        {tab === "fotos" && <Galleries galleries={data.galleries ?? []} onDone={load} />}
        {tab === "reportes" && (
          <PortalReports
            clientName={data.client?.name ?? ""}
            reports={data.reports ?? []}
            files={data.reportFiles ?? []}
            activities={data.activityReports ?? []}
          />
        )}
        {tab === "pagos" && <Payments payments={data.payments ?? []} info={data.paymentInfo} onDone={load} />}
        {tab === "contratos" && (
          <PortalContracts contracts={data.contracts ?? []} initialId={contractId} action={action} onDone={load} />
        )}
        {tab === "proyectos" && <Projects projects={data.projects ?? []} />}
        {tab === "soporte" && <Support tickets={data.tickets ?? []} onDone={load} />}
      </div>
    </>
  );
}

function LinkAccount({ onLinked }: { onLinked: () => void }) {
  const [code, setCode] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await action({ action: "link", text: code });
      onLinked();
    } catch (err) {
      alert(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto mt-10 max-w-sm rounded-sm border border-ink/10 bg-card p-8 shadow-sm">
      <h1 className="font-display text-2xl font-bold text-ink">Bienvenido</h1>
      <p className="mt-2 text-sm text-ink/60">
        Escribe el código de acceso que te mandó Simetría. Solo lo necesitas la primera vez.
      </p>
      <Field label="Código de acceso" className="mt-6">
        <input
          required
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          className={`${inputClass} font-mono tracking-widest`}
        />
      </Field>
      <Button type="submit" disabled={saving} className="mt-6 w-full">
        {saving ? "Verificando..." : "Entrar a mi portal"}
      </Button>
    </form>
  );
}

function ToApprove({ posts, onDone }: { posts: PortalPost[]; onDone: () => void }) {
  const [changes, setChanges] = useState<PortalPost | null>(null);
  const [busy, setBusy] = useState("");

  async function approve(p: PortalPost) {
    setBusy(p.id);
    try {
      await action({ action: "approvePost", id: p.id });
      onDone();
    } catch (err) {
      alert(errorMessage(err));
    } finally {
      setBusy("");
    }
  }

  if (posts.length === 0) return <Empty>No tienes publicaciones pendientes de aprobar. 🙌</Empty>;
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {posts.map((p) => (
        <Card key={p.id}>
          <div className="flex flex-wrap items-center gap-2">
            <Badge option={findOption(NETWORKS, p.network)} />
            <span className="text-xs text-ink/50">
              {p.format} · {formatDate(p.date)}
              {p.time ? ` · ${p.time}` : ""}
            </span>
          </div>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">{p.title}</h3>
          {(p.images?.length ?? 0) > 0 && (
            <div className="mt-3 flex gap-2 overflow-x-auto">
              {p.images!.map((src, i) => (
                <a key={i} href={src} target="_blank" rel="noreferrer" className="shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="h-48 w-48 rounded-sm object-cover" />
                </a>
              ))}
            </div>
          )}
          {p.copy && <p className="mt-3 whitespace-pre-line text-sm text-ink/80">{p.copy}</p>}
          {p.hashtags && <p className="mt-2 text-sm text-azul">{p.hashtags}</p>}
          {p.clientApproval === "cambios" && p.clientComment && (
            <p className="mt-3 rounded-sm bg-paper p-2 text-xs text-ink/60">
              Tu comentario anterior: {p.clientComment}
            </p>
          )}
          <div className="mt-4 flex gap-2">
            <Button onClick={() => approve(p)} disabled={busy === p.id}>
              <span className="flex items-center gap-1">
                <CheckCircle2 size={14} /> {busy === p.id ? "Aprobando..." : "Aprobar"}
              </span>
            </Button>
            <Button variant="ghost" onClick={() => setChanges(p)}>
              Pedir cambios
            </Button>
          </div>
        </Card>
      ))}
      {changes && (
        <ChangesModal
          post={changes}
          onClose={() => setChanges(null)}
          onDone={() => {
            setChanges(null);
            onDone();
          }}
        />
      )}
    </div>
  );
}

function ChangesModal({ post, onClose, onDone }: { post: PortalPost; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await action({ action: "requestChanges", id: post.id, text });
      onDone();
    } catch (err) {
      alert(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }
  return (
    <Modal title={`Cambios para "${post.title}"`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="¿Qué te gustaría cambiar?">
          <textarea required rows={4} value={text} onChange={(e) => setText(e.target.value)} className={inputClass} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Enviando..." : "Enviar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function Upcoming({ posts }: { posts: PortalPost[] }) {
  if (posts.length === 0) return <Empty>Todavía no hay publicaciones programadas.</Empty>;
  return (
    <div className="divide-y divide-ink/10 rounded-sm border border-ink/10 bg-card">
      {posts.map((p) => (
        <div key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
          <span className="w-28 font-mono text-xs text-ink/50">
            {formatDate(p.date)} {p.time ?? ""}
          </span>
          <Badge option={findOption(NETWORKS, p.network)} />
          <span className="flex-1 text-ink">{p.title}</span>
          <span className="text-xs text-ink/50">{p.status === "publicado" ? "Publicado" : "Programado"}</span>
        </div>
      ))}
    </div>
  );
}

function Payments({ payments, info, onDone }: { payments: PortalPayment[]; info?: string; onDone: () => void }) {
  const [uploading, setUploading] = useState<PortalPayment | null>(null);
  if (payments.length === 0) return <Empty>No tienes pagos registrados.</Empty>;
  return (
    <>
      {info && <Card className="mb-4 text-sm text-ink/70">{info}</Card>}
      <div className="divide-y divide-ink/10 rounded-sm border border-ink/10 bg-card">
        {payments.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
            <span className="min-w-0 flex-1">
              <span className="font-medium text-ink">{p.concept}</span>
              <span className="block text-xs text-ink/50">
                {p.status === "pagado" ? `Pagado ${formatDate(p.paidDate)}` : `Vence ${formatDate(p.dueDate)}`}
              </span>
            </span>
            <b className="text-ink">{money(p.amount)}</b>
            <Badge option={findOption(PAYMENT_STATUSES, p.status)} />
            {(p.status === "pendiente" || p.status === "vencido") &&
              (p.hasReceipt ? (
                <span className="text-xs text-emerald-700">Comprobante enviado</span>
              ) : (
                <Button variant="ghost" className="px-3 py-1" onClick={() => setUploading(p)}>
                  <span className="flex items-center gap-1">
                    <Upload size={13} /> Subir comprobante
                  </span>
                </Button>
              ))}
          </div>
        ))}
      </div>
      {uploading && (
        <ReceiptModal
          payment={uploading}
          onClose={() => setUploading(null)}
          onDone={() => {
            setUploading(null);
            onDone();
          }}
        />
      )}
    </>
  );
}

function ReceiptModal({ payment, onClose, onDone }: { payment: PortalPayment; onClose: () => void; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setSaving(true);
    try {
      const result = await uploadData({
        path: ({ identityId }) => `portal/${identityId}/comprobantes/${Date.now()}-${file.name}`,
        data: file,
      }).result;
      await action({ action: "attachReceipt", id: payment.id, text: note, extra: result.path });
      onDone();
    } catch (err) {
      alert("No se pudo subir: " + errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={`Comprobante: ${payment.concept}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-sm text-ink/60">
          {money(payment.amount)} · vence {formatDate(payment.dueDate)}
        </p>
        <Field label="Archivo (foto o PDF)">
          <input
            required
            type="file"
            accept="image/*,application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className={inputClass}
          />
        </Field>
        <Field label="Nota (opcional)">
          <input value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving || !file}>
            {saving ? "Subiendo..." : "Enviar comprobante"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function Projects({ projects }: { projects: PortalProject[] }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {projects.map((p) => (
        <Card key={p.id}>
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-lg font-bold text-ink">{p.name}</h3>
            <Badge option={findOption(PROJECT_STATUSES, p.status)} />
          </div>
          {p.progress != null && (
            <>
              <div className="mt-3 h-2 w-full rounded-full bg-ink/10">
                <div className="h-2 rounded-full bg-azul" style={{ width: `${Math.min(p.progress, 100)}%` }} />
              </div>
              <p className="mt-1 text-xs text-ink/50">{p.progress}% de avance</p>
            </>
          )}
          {p.dueDate && <p className="mt-2 text-sm text-ink/60">Entrega estimada: {formatDate(p.dueDate)}</p>}
          <div className="mt-3 flex flex-wrap gap-3 text-sm">
            {p.stagingUrl && (
              <a href={p.stagingUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-azul hover:underline">
                <ExternalLink size={14} /> Ver versión de prueba
              </a>
            )}
            {p.url && (
              <a href={p.url} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-azul hover:underline">
                <ExternalLink size={14} /> Ver sitio
              </a>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}

function Support({ tickets, onDone }: { tickets: PortalTicket[]; onDone: () => void }) {
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<PortalTicket | null>(null);
  return (
    <>
      <div className="mb-4 flex justify-between gap-3">
        <p className="text-sm text-ink/60">¿Necesitas un cambio o algo no funciona? Abre un ticket y te respondemos aquí.</p>
        <Button onClick={() => setCreating(true)}>Nuevo ticket</Button>
      </div>
      {tickets.length === 0 ? (
        <Empty>No tienes tickets.</Empty>
      ) : (
        <div className="divide-y divide-ink/10 rounded-sm border border-ink/10 bg-card">
          {tickets.map((t) => (
            <button
              key={t.id}
              onClick={() => setOpen(t)}
              className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left text-sm hover:bg-paper"
            >
              <span className="flex-1 font-medium text-ink">{t.title}</span>
              {t.comments.length > 0 && (
                <span className="flex items-center gap-1 text-xs text-ink/50">
                  <MessageSquare size={13} /> {t.comments.length}
                </span>
              )}
              <span className="text-xs text-ink/50">{new Date(t.createdAt).toLocaleDateString("es-MX")}</span>
              <Badge option={findOption(TICKET_STATUSES, t.status)} />
            </button>
          ))}
        </div>
      )}
      {creating && (
        <NewTicketModal
          onClose={() => setCreating(false)}
          onDone={() => {
            setCreating(false);
            onDone();
          }}
        />
      )}
      {open && (
        <TicketThread
          ticket={open}
          onClose={() => setOpen(null)}
          onDone={() => {
            setOpen(null);
            onDone();
          }}
        />
      )}
    </>
  );
}

function NewTicketModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await action({ action: "createTicket", text: title, extra: description });
      onDone();
    } catch (err) {
      alert(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }
  return (
    <Modal title="Nuevo ticket" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="¿Qué necesitas? *">
          <input
            required
            value={title}
            placeholder="Ej. Cambiar el horario en la página"
            onChange={(e) => setTitle(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Detalles">
          <textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Enviando..." : "Enviar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function TicketThread({ ticket, onClose, onDone }: { ticket: PortalTicket; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await action({ action: "commentTicket", id: ticket.id, text });
      onDone();
    } catch (err) {
      alert(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }
  return (
    <Modal wide title={ticket.title} onClose={onClose}>
      <p className="text-xs text-ink/50">
        {labelOf(TICKET_STATUSES, ticket.status)} · abierto el {new Date(ticket.createdAt).toLocaleDateString("es-MX")}
      </p>
      {ticket.description && <p className="mt-3 whitespace-pre-line text-sm text-ink/80">{ticket.description}</p>}
      <div className="mt-4 max-h-72 space-y-2 overflow-y-auto">
        {ticket.comments.map((c, i) => (
          <div key={i} className={`rounded-sm p-3 text-sm ${c.fromClient ? "ml-8 bg-azul/10" : "bg-paper"}`}>
            <p className="text-xs text-ink/50">
              <b className="text-ink">{c.fromClient ? "Tú" : c.author}</b> · {new Date(c.at).toLocaleString("es-MX")}
            </p>
            <p className="mt-1 whitespace-pre-line text-ink/80">{c.text}</p>
          </div>
        ))}
      </div>
      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <textarea
          required
          rows={3}
          value={text}
          placeholder="Escribe un mensaje"
          onChange={(e) => setText(e.target.value)}
          className={inputClass}
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cerrar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Enviando..." : "Enviar mensaje"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------- Fotos ----------------

function Galleries({ galleries, onDone }: { galleries: PortalGallerySummary[]; onDone: () => void }) {
  const [openId, setOpenId] = useState<string | null>(null);
  if (openId) {
    return (
      <GalleryView
        id={openId}
        onBack={() => {
          setOpenId(null);
          onDone();
        }}
      />
    );
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {galleries.map((g) => (
        <button key={g.id} onClick={() => setOpenId(g.id)} className="text-left">
          <Card className="h-full overflow-hidden p-0 transition hover:border-azul/40">
            {g.cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={g.cover} alt="" className="aspect-[4/3] w-full object-cover" />
            ) : (
              <div className="aspect-[4/3] w-full bg-ink/5" />
            )}
            <div className="p-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-lg font-bold text-ink">{g.title}</h3>
                <Badge option={findOption(GALLERY_STATUSES, g.status)} />
              </div>
              <p className="mt-1 text-sm text-ink/60">
                {g.shootDate ? `${formatDate(g.shootDate)} · ` : ""}
                {g.count} fotos{g.selectedCount ? ` · ${g.selectedCount} elegidas` : ""}
              </p>
            </div>
          </Card>
        </button>
      ))}
    </div>
  );
}

function GalleryView({ id, onBack }: { id: string; onBack: () => void }) {
  const [gallery, setGallery] = useState<PortalGallery | null>(null);
  const [error, setError] = useState("");
  const [viewer, setViewer] = useState<number | null>(null);
  const [decision, setDecision] = useState<"aprobar" | "cambios" | null>(null);
  const [downloading, setDownloading] = useState("");

  const load = useCallback(async () => {
    try {
      const { data, errors } = await adminClient.queries.portalGallery({ id });
      if (errors) throw errors;
      const res = parse<PortalGallery & { ok?: boolean; error?: string }>(data);
      if (res.ok === false) throw new Error(res.error);
      setGallery(res);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  if (error) return <Empty>No pudimos abrir la galería: {error}</Empty>;
  if (!gallery) return <Empty>Cargando fotos...</Empty>;

  const g = gallery;
  const locked = g.status === "aprobada";
  const chosen = g.photos.filter((p) => p.selected).length;
  const hasLight = g.photos.some((p) => p.light);
  const allLight = hasLight && g.photos.every((p) => p.light);

  async function toggle(p: PortalPhoto) {
    if (locked) return;
    const next = !p.selected;
    // Se marca al instante y se confirma con el servidor
    setGallery((prev) =>
      prev && { ...prev, photos: prev.photos.map((x) => (x.path === p.path ? { ...x, selected: next } : x)) }
    );
    try {
      await action({ action: "selectPhoto", id: g.id, extra: p.path, text: next ? "1" : "0" });
    } catch (err) {
      alert(errorMessage(err));
      setGallery((prev) =>
        prev && { ...prev, photos: prev.photos.map((x) => (x.path === p.path ? { ...x, selected: !next } : x)) }
      );
    }
  }

  async function downloadAll(onlyChosen: boolean) {
    const list = g.photos.filter((p) => p.download && (!onlyChosen || p.selected));
    for (let i = 0; i < list.length; i++) {
      setDownloading(`Descargando ${i + 1} de ${list.length}...`);
      const a = document.createElement("a");
      a.href = list[i].download!;
      a.download = list[i].name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      // Pausa corta para que el navegador no bloquee las descargas
      await new Promise((r) => setTimeout(r, 700));
    }
    setDownloading("");
  }

  return (
    <>
      <button onClick={onBack} className="flex items-center gap-1 text-sm text-ink/60 hover:text-ink">
        <ArrowLeft size={16} /> Todas las galerías
      </button>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-ink">{g.title}</h2>
          <p className="text-sm text-ink/60">
            {g.shootDate ? `${formatDate(g.shootDate)} · ` : ""}
            {g.photos.length} fotos
          </p>
        </div>
        <Badge option={findOption(GALLERY_STATUSES, g.status)} />
      </div>
      {g.description && <p className="mt-3 whitespace-pre-line text-sm text-ink/80">{g.description}</p>}

      <Card className="mt-4 flex flex-wrap items-center gap-3 text-sm">
        <span className="flex-1 text-ink/70">
          {locked
            ? "Aprobaste esta galería. ¡Gracias!"
            : g.maxSelections
              ? `Toca el corazón para elegir tus favoritas: llevas ${chosen} de ${g.maxSelections}.`
              : `Toca el corazón para marcar tus favoritas (${chosen} elegidas).`}
        </span>
        {!locked && (
          <>
            <Button onClick={() => setDecision("aprobar")}>
              <span className="flex items-center gap-1">
                <CheckCircle2 size={14} /> Aprobar
              </span>
            </Button>
            <Button variant="ghost" onClick={() => setDecision("cambios")}>
              Pedir cambios
            </Button>
          </>
        )}
      </Card>

      {hasLight && (
        <Card className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <span className="flex-1 text-ink/70">
            {allLight ? "Las fotos" : "Algunas fotos"} que ves y descargas aquí son una versión ligera.{" "}
            {g.downloadLink
              ? "Las originales, en tamaño completo, están en Drive."
              : "Las originales, en tamaño completo, te las compartiremos por Drive."}
          </span>
          {g.downloadLink && (
            <a
              href={g.downloadLink}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 rounded-full bg-azul px-4 py-2 font-mono text-xs uppercase tracking-wider text-paper"
            >
              <ExternalLink size={14} /> Descargar originales
            </a>
          )}
        </Card>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
        <Button variant="ghost" className="px-3 py-1" onClick={() => downloadAll(false)} disabled={!!downloading}>
          <span className="flex items-center gap-1">
            <Download size={13} /> Descargar todas{allLight && " (ligeras)"}
          </span>
        </Button>
        {chosen > 0 && (
          <Button variant="ghost" className="px-3 py-1" onClick={() => downloadAll(true)} disabled={!!downloading}>
            <span className="flex items-center gap-1">
              <Download size={13} /> Descargar elegidas{allLight && " ligeras"} ({chosen})
            </span>
          </Button>
        )}
        {g.downloadLink && !hasLight && (
          <a href={g.downloadLink} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-azul hover:underline">
            <ExternalLink size={14} /> Descarga completa (zip)
          </a>
        )}
        {downloading && <span className="text-azul">{downloading}</span>}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {g.photos.map((p, i) => (
          <div key={p.path} className="relative overflow-hidden rounded-sm border border-ink/10 bg-card">
            <button onClick={() => setViewer(i)} className="block w-full">
              {p.preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.preview} alt={p.name} loading="lazy" className="aspect-square w-full object-cover" />
              ) : (
                <div className="aspect-square w-full bg-ink/5" />
              )}
            </button>
            <button
              onClick={() => toggle(p)}
              disabled={locked}
              aria-label={p.selected ? "Quitar de favoritas" : "Elegir"}
              className={`absolute right-2 top-2 rounded-full p-2 shadow ${
                p.selected ? "bg-azul text-paper" : "bg-paper/90 text-ink/60"
              } ${locked ? "cursor-default" : ""}`}
            >
              <Heart size={16} fill={p.selected ? "currentColor" : "none"} />
            </button>
            {p.download && (
              <a
                href={p.download}
                download={p.name}
                aria-label={p.light ? "Descargar versión ligera" : "Descargar"}
                className="absolute bottom-2 right-2 rounded-full bg-paper/90 p-2 text-ink/70 shadow hover:text-ink"
              >
                <Download size={14} />
              </a>
            )}
          </div>
        ))}
      </div>

      {viewer != null && g.photos[viewer] && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/90 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setViewer(null);
          }}
        >
          <button onClick={() => setViewer(null)} aria-label="Cerrar" className="absolute right-4 top-4 text-paper">
            <X size={28} />
          </button>
          {viewer > 0 && (
            <button
              onClick={() => setViewer(viewer - 1)}
              className="absolute left-2 top-1/2 rounded-full bg-paper/20 px-3 py-2 text-2xl text-paper"
              aria-label="Anterior"
            >
              ‹
            </button>
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={g.photos[viewer].preview ?? ""}
            alt={g.photos[viewer].name}
            className="max-h-[85vh] max-w-full object-contain"
          />
          {viewer < g.photos.length - 1 && (
            <button
              onClick={() => setViewer(viewer + 1)}
              className="absolute right-2 top-1/2 rounded-full bg-paper/20 px-3 py-2 text-2xl text-paper"
              aria-label="Siguiente"
            >
              ›
            </button>
          )}
          <div className="absolute bottom-4 flex gap-3">
            <Button onClick={() => toggle(g.photos[viewer])} disabled={locked}>
              <span className="flex items-center gap-1">
                <Heart size={14} fill={g.photos[viewer].selected ? "currentColor" : "none"} />
                {g.photos[viewer].selected ? "Elegida" : "Elegir"}
              </span>
            </Button>
            {g.photos[viewer].download && (
              <a
                href={g.photos[viewer].download!}
                download={g.photos[viewer].name}
                className="rounded-full bg-paper px-4 py-2 font-mono text-xs uppercase tracking-wider text-ink"
              >
                {g.photos[viewer].light ? "Descargar ligera" : "Descargar"}
              </a>
            )}
          </div>
        </div>
      )}

      {decision && (
        <GalleryDecisionModal
          gallery={g}
          kind={decision}
          chosen={chosen}
          onClose={() => setDecision(null)}
          onDone={() => {
            setDecision(null);
            load();
          }}
        />
      )}
    </>
  );
}

function GalleryDecisionModal({
  gallery,
  kind,
  chosen,
  onClose,
  onDone,
}: {
  gallery: PortalGallery;
  kind: "aprobar" | "cambios";
  chosen: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await action({ action: kind === "aprobar" ? "approveGallery" : "galleryChanges", id: gallery.id, text });
      onDone();
    } catch (err) {
      alert(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }
  const missing = gallery.maxSelections ? gallery.maxSelections - chosen : 0;
  return (
    <Modal title={kind === "aprobar" ? "Aprobar fotos" : "Pedir cambios"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {kind === "aprobar" && (
          <p className="text-sm text-ink/70">
            {chosen > 0 ? `Elegiste ${chosen} fotos. ` : ""}
            {missing > 0 ? `Todavía puedes elegir ${missing} más. ` : ""}
            Al aprobar ya no podrás cambiar tu selección.
          </p>
        )}
        <Field label={kind === "aprobar" ? "Comentario (opcional)" : "¿Qué te gustaría cambiar?"}>
          <textarea
            required={kind === "cambios"}
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className={inputClass}
          />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Enviando..." : kind === "aprobar" ? "Aprobar" : "Enviar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
