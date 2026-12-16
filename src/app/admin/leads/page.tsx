"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { adminClient, errorMessage, listAll, type Lead } from "@/lib/admin/client";
import {
  LEAD_SOURCES,
  LEAD_STATUSES,
  SERVICES,
  formatDate,
  labelOf,
  money,
  toISODate,
} from "@/lib/admin/constants";
import ClientForm, { emptyClientDraft } from "@/components/admin/ClientForm";
import { Button, Empty, Field, Modal, PageHeader, inputClass } from "@/components/admin/ui";

type LeadDraft = {
  name: string;
  email: string;
  phone: string;
  company: string;
  service: string;
  source: string;
  status: string;
  estimatedValue: string;
  followUpDate: string;
  message: string;
  notes: string;
};

function draftFromLead(l?: Lead): LeadDraft {
  return {
    name: l?.name ?? "",
    email: l?.email ?? "",
    phone: l?.phone ?? "",
    company: l?.company ?? "",
    service: l?.service ?? "redes",
    source: l?.source ?? (l ? "web" : "instagram"),
    status: l?.status ?? "nuevo",
    estimatedValue: l?.estimatedValue != null ? String(l.estimatedValue) : "",
    followUpDate: l?.followUpDate ?? "",
    message: l?.message ?? "",
    notes: l?.notes ?? "",
  };
}

const orNull = (s: string) => (s.trim() === "" ? null : s.trim());

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [showLost, setShowLost] = useState(false);
  const [editing, setEditing] = useState<Lead | "new" | null>(null);
  const [converting, setConverting] = useState<Lead | null>(null);

  async function load() {
    const data = await listAll((nextToken) =>
      adminClient.models.ContactSubmission.list({ nextToken })
    );
    setLeads(
      data.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    );
    setLoading(false);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  const columns = useMemo(
    () =>
      LEAD_STATUSES.filter((s) => showLost || s.value !== "perdido").map((s) => ({
        ...s,
        items: leads.filter((l) => (l.status ?? "nuevo") === s.value),
      })),
    [leads, showLost]
  );

  const today = toISODate(new Date());
  const pipelineValue = leads
    .filter((l) => ["nuevo", "contactado", "propuesta"].includes(l.status ?? "nuevo"))
    .reduce((s, l) => s + (l.estimatedValue ?? 0), 0);

  async function moveLead(lead: Lead, status: string) {
    if (status === "ganado" && !lead.clientId) {
      setConverting(lead);
      return;
    }
    setLeads((prev) => prev.map((l) => (l.id === lead.id ? { ...l, status } : l)));
    const { errors } = await adminClient.models.ContactSubmission.update({ id: lead.id, status });
    if (errors) {
      alert("Error al mover el lead: " + errorMessage(errors));
      load();
    }
  }

  return (
    <>
      <PageHeader
        title="Leads"
        subtitle={`Prospectos del formulario web y de redes. En negociación: ${money(pipelineValue)}`}
        actions={
          <>
            <Button variant="ghost" onClick={() => setShowLost(!showLost)}>
              {showLost ? "Ocultar perdidos" : "Ver perdidos"}
            </Button>
            <Button onClick={() => setEditing("new")}>
              <span className="flex items-center gap-1">
                <Plus size={14} /> Nuevo lead
              </span>
            </Button>
          </>
        }
      />

      {loading ? (
        <Empty>Cargando leads...</Empty>
      ) : (
        <div className="mt-6 flex gap-4 overflow-x-auto pb-4">
          {columns.map((col) => (
            <section key={col.value} className="w-72 shrink-0">
              <header className="mb-3 flex items-center justify-between">
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-wider ${col.color}`}
                >
                  {col.label}
                </span>
                <span className="font-mono text-xs text-ink/40">{col.items.length}</span>
              </header>
              <div className="space-y-3">
                {col.items.length === 0 && (
                  <p className="rounded-sm border border-dashed border-ink/15 p-4 text-center text-xs text-ink/40">
                    Vacío
                  </p>
                )}
                {col.items.map((l) => {
                  const overdue =
                    l.followUpDate &&
                    l.followUpDate < today &&
                    !["ganado", "perdido"].includes(l.status ?? "nuevo");
                  return (
                    <article
                      key={l.id}
                      className="cursor-pointer rounded-sm border border-ink/10 bg-card p-4 shadow-sm transition hover:border-azul/50"
                      onClick={() => setEditing(l)}
                    >
                      <p className="font-display font-bold text-ink">{l.name}</p>
                      {l.company && <p className="text-xs text-ink/60">{l.company}</p>}
                      <p className="mt-1 line-clamp-2 text-sm text-ink/60">{l.message}</p>
                      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-wider text-ink/40">
                        <span>{labelOf(LEAD_SOURCES, l.source ?? "web")}</span>
                        {l.service && <span>{labelOf(SERVICES, l.service)}</span>}
                        {l.estimatedValue != null && <span className="text-ink/70">{money(l.estimatedValue)}</span>}
                      </div>
                      {l.followUpDate && (
                        <p className={`mt-2 text-xs ${overdue ? "font-semibold text-red-600" : "text-ink/50"}`}>
                          Seguimiento: {formatDate(l.followUpDate)}
                          {overdue ? " (vencido)" : ""}
                        </p>
                      )}
                      {l.clientId && (
                        <Link
                          href="/admin/clientes"
                          onClick={(e) => e.stopPropagation()}
                          className="mt-2 block text-xs text-emerald-700 hover:underline"
                        >
                          Ya es cliente →
                        </Link>
                      )}
                      <select
                        value={l.status ?? "nuevo"}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => moveLead(l, e.target.value)}
                        className="mt-3 w-full rounded-sm border border-ink/15 bg-paper px-2 py-1 text-xs text-ink"
                        aria-label="Mover a"
                      >
                        {LEAD_STATUSES.map((s) => (
                          <option key={s.value} value={s.value}>
                            Mover a: {s.label}
                          </option>
                        ))}
                      </select>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {editing && (
        <LeadModal
          lead={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await load();
          }}
          onConvert={(l) => {
            setEditing(null);
            setConverting(l);
          }}
        />
      )}

      {converting && (
        <Modal wide title={`Convertir a cliente: ${converting.name}`} onClose={() => setConverting(null)}>
          <p className="mb-4 text-sm text-ink/60">
            Revisa los datos. Al guardar, el lead se marca como ganado y queda ligado al cliente.
          </p>
          <ClientForm
            initial={{
              ...emptyClientDraft(),
              name: converting.company || converting.name,
              contactName: converting.name,
              email: converting.email,
              phone: converting.phone ?? "",
              services: [converting.service ?? "redes"],
              monthlyFee: converting.estimatedValue != null ? String(converting.estimatedValue) : "",
              notes: converting.notes ?? "",
            }}
            onCancel={() => setConverting(null)}
            onSaved={async (client) => {
              await adminClient.models.ContactSubmission.update({
                id: converting.id,
                status: "ganado",
                clientId: client.id,
              });
              setConverting(null);
              await load();
            }}
          />
        </Modal>
      )}
    </>
  );
}

function LeadModal({
  lead,
  onClose,
  onSaved,
  onConvert,
}: {
  lead?: Lead;
  onClose: () => void;
  onSaved: () => void;
  onConvert: (l: Lead) => void;
}) {
  const [d, setD] = useState<LeadDraft>(() => draftFromLead(lead));
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof LeadDraft>(k: K, v: LeadDraft[K]) =>
    setD((prev) => ({ ...prev, [k]: v }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const payload = {
      name: d.name.trim(),
      email: d.email.trim(),
      message: d.message.trim() || "(sin mensaje)",
      phone: orNull(d.phone),
      company: orNull(d.company),
      service: d.service,
      source: d.source,
      status: d.status,
      estimatedValue: d.estimatedValue.trim() === "" ? null : Number(d.estimatedValue),
      followUpDate: orNull(d.followUpDate),
      notes: orNull(d.notes),
    };
    try {
      const res = lead
        ? await adminClient.models.ContactSubmission.update({ id: lead.id, ...payload })
        : await adminClient.models.ContactSubmission.create(payload);
      if (res.errors) throw res.errors;
      onSaved();
    } catch (err) {
      alert("Error al guardar: " + errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!lead || !confirm(`¿Eliminar el lead de ${lead.name}? No se puede deshacer.`)) return;
    const { errors } = await adminClient.models.ContactSubmission.delete({ id: lead.id });
    if (errors) alert("Error al eliminar: " + errorMessage(errors));
    else onSaved();
  }

  return (
    <Modal wide title={lead ? lead.name : "Nuevo lead"} onClose={onClose}>
      {lead && (
        <div className="mb-5 rounded-sm bg-paper p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink/40">
            Mensaje original · {new Date(lead.createdAt).toLocaleString("es-MX")}
          </p>
          <p className="mt-2 whitespace-pre-line text-sm text-ink/80">{lead.message}</p>
          <div className="mt-3 flex flex-wrap gap-3 text-sm">
            <a href={`mailto:${lead.email}`} className="text-azul hover:underline">
              Responder por correo
            </a>
            {lead.phone && (
              <a
                href={`https://wa.me/${lead.phone.replace(/\D/g, "")}`}
                target="_blank"
                rel="noreferrer"
                className="text-azul hover:underline"
              >
                Escribir por WhatsApp
              </a>
            )}
          </div>
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre *">
            <input required value={d.name} onChange={(e) => set("name", e.target.value)} className={inputClass} />
          </Field>
          <Field label="Negocio / marca">
            <input value={d.company} onChange={(e) => set("company", e.target.value)} className={inputClass} />
          </Field>
          <Field label="Correo *">
            <input
              required
              type="email"
              value={d.email}
              onChange={(e) => set("email", e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Teléfono / WhatsApp">
            <input value={d.phone} onChange={(e) => set("phone", e.target.value)} className={inputClass} />
          </Field>
          <Field label="Le interesa">
            <select value={d.service} onChange={(e) => set("service", e.target.value)} className={inputClass}>
              {SERVICES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Llegó por">
            <select value={d.source} onChange={(e) => set("source", e.target.value)} className={inputClass}>
              {LEAD_SOURCES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Etapa">
            <select value={d.status} onChange={(e) => set("status", e.target.value)} className={inputClass}>
              {LEAD_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Valor estimado al mes (MXN)">
            <input
              type="number"
              min="0"
              step="any"
              value={d.estimatedValue}
              onChange={(e) => set("estimatedValue", e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Próximo seguimiento">
            <input
              type="date"
              value={d.followUpDate}
              onChange={(e) => set("followUpDate", e.target.value)}
              className={inputClass}
            />
          </Field>
          {!lead && (
            <Field label="Qué busca" className="sm:col-span-2">
              <textarea rows={3} value={d.message} onChange={(e) => set("message", e.target.value)} className={inputClass} />
            </Field>
          )}
          <Field label="Notas internas" className="sm:col-span-2">
            <textarea
              rows={3}
              value={d.notes}
              placeholder="Qué se habló, presupuesto, objeciones..."
              onChange={(e) => set("notes", e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            {lead && (
              <Button type="button" variant="danger" onClick={handleDelete}>
                Eliminar
              </Button>
            )}
            {lead && !lead.clientId && (
              <Button type="button" variant="ghost" onClick={() => onConvert(lead)}>
                Convertir a cliente
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Guardando..." : "Guardar"}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
