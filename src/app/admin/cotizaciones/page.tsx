"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Mail, Plus, Printer, Trash2 } from "lucide-react";
import {
  adminClient,
  errorMessage,
  listAll,
  listClients,
  type Client,
  type Lead,
  type Quote,
  type QuoteItem,
  type ServicePackage,
} from "@/lib/admin/client";
import {
  BILLING,
  IVA,
  QUOTE_STATUSES,
  SERVICES,
  addDays,
  findOption,
  formatDate,
  labelOf,
  money,
  toISODate,
} from "@/lib/admin/constants";
import { Badge, Button, Card, Empty, Field, Modal, PageHeader, inputClass } from "@/components/admin/ui";

type Tab = "cotizaciones" | "paquetes";

type ItemDraft = { description: string; detail: string; quantity: string; unitPrice: string; billing: string };

function totals(items: QuoteItem[] | ItemDraft[], discount: number, includeTax: boolean) {
  let monthly = 0;
  let once = 0;
  for (const it of items) {
    const line = Number(it.quantity || 0) * Number(it.unitPrice || 0);
    if (it.billing === "mensual") monthly += line;
    else once += line;
  }
  // El descuento se aplica primero al pago único y lo que sobre a la mensualidad
  const discOnce = Math.min(discount, once);
  const discMonthly = Math.min(discount - discOnce, monthly);
  const subOnce = once - discOnce;
  const subMonthly = monthly - discMonthly;
  const tax = includeTax ? IVA : 0;
  return {
    once,
    monthly,
    subOnce,
    subMonthly,
    taxOnce: subOnce * tax,
    taxMonthly: subMonthly * tax,
    totalOnce: subOnce * (1 + tax),
    totalMonthly: subMonthly * (1 + tax),
  };
}

export default function CotizacionesPage() {
  const [tab, setTab] = useState<Tab>("cotizaciones");
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Quote | "new" | null>(null);
  const [viewing, setViewing] = useState<Quote | null>(null);
  const [editingPkg, setEditingPkg] = useState<ServicePackage | "new" | null>(null);

  const load = useCallback(async () => {
    const [q, p, c, l] = await Promise.all([
      listAll((nextToken) => adminClient.models.Quote.list({ nextToken })),
      listAll((nextToken) => adminClient.models.ServicePackage.list({ nextToken })),
      listClients(true),
      listAll((nextToken) => adminClient.models.ContactSubmission.list({ nextToken })),
    ]);
    setQuotes(q.sort((a, b) => b.number.localeCompare(a.number)));
    setPackages(p.sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name, "es")));
    setClients(c);
    setLeads(l.filter((x) => !["ganado", "perdido"].includes(x.status ?? "nuevo")));
    setLoading(false);
    return q;
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  if (viewing) {
    return (
      <QuoteView
        quote={viewing}
        onBack={() => setViewing(null)}
        onEdit={() => {
          setEditing(viewing);
          setViewing(null);
        }}
        onChanged={async () => {
          const q = await load();
          setViewing(q.find((x) => x.id === viewing.id) ?? null);
        }}
      />
    );
  }

  return (
    <>
      <PageHeader
        title="Cotizaciones"
        subtitle="Arma propuestas desde tu catálogo de paquetes y descárgalas en PDF."
        actions={
          tab === "cotizaciones" ? (
            <Button onClick={() => setEditing("new")}>
              <span className="flex items-center gap-1">
                <Plus size={14} /> Nueva cotización
              </span>
            </Button>
          ) : (
            <Button onClick={() => setEditingPkg("new")}>
              <span className="flex items-center gap-1">
                <Plus size={14} /> Nuevo paquete
              </span>
            </Button>
          )
        }
      />

      <div className="mt-6 flex rounded-full border border-ink/15 p-0.5 w-fit">
        {(
          [
            ["cotizaciones", `Cotizaciones (${quotes.length})`],
            ["paquetes", `Catálogo de paquetes (${packages.length})`],
          ] as [Tab, string][]
        ).map(([v, label]) => (
          <button
            key={v}
            onClick={() => setTab(v)}
            className={`rounded-full px-3 py-1 text-xs ${tab === v ? "bg-ink text-paper" : "text-ink/60"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <Empty>Cargando...</Empty>
      ) : tab === "cotizaciones" ? (
        quotes.length === 0 ? (
          <Empty>
            Todavía no hay cotizaciones.{" "}
            {packages.length === 0 && "Te conviene empezar cargando tus paquetes en el catálogo."}
          </Empty>
        ) : (
          <div className="mt-4 divide-y divide-ink/10 rounded-sm border border-ink/10 bg-card">
            {quotes.map((q) => {
              const t = totals(
                (q.items ?? []).filter((i): i is QuoteItem => !!i),
                q.discount ?? 0,
                !!q.includeTax
              );
              return (
                <button
                  key={q.id}
                  onClick={() => setViewing(q)}
                  className="flex w-full flex-wrap items-center gap-4 px-4 py-3 text-left hover:bg-paper"
                >
                  <span className="w-28 font-mono text-xs text-ink/50">{q.number}</span>
                  <span className="min-w-0 flex-1">
                    <span className="font-medium text-ink">{q.recipientCompany || q.recipientName}</span>
                    <span className="block text-xs text-ink/50">{formatDate(q.date)}</span>
                  </span>
                  <span className="text-right text-sm text-ink">
                    {t.totalOnce > 0 && <span className="block">{money(t.totalOnce)} único</span>}
                    {t.totalMonthly > 0 && <span className="block">{money(t.totalMonthly)} / mes</span>}
                  </span>
                  <Badge option={findOption(QUOTE_STATUSES, q.status)} />
                </button>
              );
            })}
          </div>
        )
      ) : packages.length === 0 ? (
        <Empty>Agrega tus paquetes (ej. &quot;Redes Básico: 8 posts al mes&quot;) para armar cotizaciones más rápido.</Empty>
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {packages.map((p) => (
            <Card key={p.id} className={p.active === false ? "opacity-50" : ""}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-ink/40">
                    {labelOf(SERVICES, p.category)}
                  </p>
                  <h3 className="font-display text-lg font-bold text-ink">{p.name}</h3>
                </div>
                <Button variant="ghost" className="px-3 py-1" onClick={() => setEditingPkg(p)}>
                  Editar
                </Button>
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-ink">
                {money(p.price)}
                <span className="text-sm font-normal text-ink/50">
                  {p.billing === "mensual" ? " / mes" : " pago único"}
                </span>
              </p>
              {p.description && <p className="mt-2 text-sm text-ink/60">{p.description}</p>}
              {(p.includes ?? []).length > 0 && (
                <ul className="mt-3 space-y-1 text-sm text-ink/70">
                  {(p.includes ?? []).map((i, k) => (
                    <li key={k}>• {i}</li>
                  ))}
                </ul>
              )}
            </Card>
          ))}
        </div>
      )}

      {editing && (
        <QuoteModal
          quote={editing === "new" ? undefined : editing}
          quotes={quotes}
          packages={packages.filter((p) => p.active !== false)}
          clients={clients}
          leads={leads}
          onClose={() => setEditing(null)}
          onSaved={async (saved) => {
            setEditing(null);
            await load();
            setViewing(saved);
          }}
        />
      )}
      {editingPkg && (
        <PackageModal
          pkg={editingPkg === "new" ? undefined : editingPkg}
          onClose={() => setEditingPkg(null)}
          onSaved={async () => {
            setEditingPkg(null);
            await load();
          }}
        />
      )}
    </>
  );
}

// ---------------- Paquetes ----------------

function PackageModal({
  pkg,
  onClose,
  onSaved,
}: {
  pkg?: ServicePackage;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(pkg?.name ?? "");
  const [category, setCategory] = useState(pkg?.category ?? "redes");
  const [description, setDescription] = useState(pkg?.description ?? "");
  const [includes, setIncludes] = useState((pkg?.includes ?? []).join("\n"));
  const [price, setPrice] = useState(pkg ? String(pkg.price) : "");
  const [billing, setBilling] = useState(pkg?.billing ?? "mensual");
  const [order, setOrder] = useState(pkg?.order != null ? String(pkg.order) : "");
  const [active, setActive] = useState(pkg?.active !== false);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const payload = {
      name: name.trim(),
      category,
      description: description.trim() || null,
      includes: includes
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      price: Number(price),
      billing,
      order: order ? Number(order) : null,
      active,
    };
    try {
      const res = pkg
        ? await adminClient.models.ServicePackage.update({ id: pkg.id, ...payload })
        : await adminClient.models.ServicePackage.create(payload);
      if (res.errors) throw res.errors;
      onSaved();
    } catch (err) {
      alert("Error al guardar: " + errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!pkg || !confirm(`¿Eliminar el paquete "${pkg.name}"? Las cotizaciones ya hechas no cambian.`)) return;
    const { errors } = await adminClient.models.ServicePackage.delete({ id: pkg.id });
    if (errors) alert("Error al eliminar: " + errorMessage(errors));
    else onSaved();
  }

  return (
    <Modal title={pkg ? "Editar paquete" : "Nuevo paquete"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Nombre *">
          <input
            required
            value={name}
            placeholder="Ej. Redes Básico"
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Servicio">
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
              {SERVICES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Precio (MXN) *">
            <input
              required
              type="number"
              min="0"
              step="any"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Cobro">
            <select value={billing} onChange={(e) => setBilling(e.target.value)} className={inputClass}>
              {BILLING.map((b) => (
                <option key={b.value} value={b.value}>
                  {b.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Descripción corta">
          <input value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Qué incluye (una cosa por línea)">
          <textarea
            rows={5}
            value={includes}
            placeholder={"8 publicaciones al mes\n8 historias\nReporte mensual"}
            onChange={(e) => setIncludes(e.target.value)}
            className={inputClass}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Orden en la lista">
            <input type="number" value={order} onChange={(e) => setOrder(e.target.value)} className={inputClass} />
          </Field>
          <label className="flex items-center gap-2 pt-5 text-sm text-ink/70">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            Activo (se puede usar en cotizaciones)
          </label>
        </div>
        <div className="flex justify-between gap-2">
          <div>
            {pkg && (
              <Button type="button" variant="danger" onClick={handleDelete}>
                Eliminar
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

// ---------------- Cotización: editor ----------------

function nextNumber(quotes: Quote[]): string {
  const year = new Date().getFullYear();
  const prefix = `COT-${year}-`;
  const max = quotes
    .map((q) => q.number)
    .filter((n) => n.startsWith(prefix))
    .map((n) => Number(n.slice(prefix.length)) || 0)
    .reduce((a, b) => Math.max(a, b), 0);
  return `${prefix}${String(max + 1).padStart(3, "0")}`;
}

function QuoteModal({
  quote,
  quotes,
  packages,
  clients,
  leads,
  onClose,
  onSaved,
}: {
  quote?: Quote;
  quotes: Quote[];
  packages: ServicePackage[];
  clients: Client[];
  leads: Lead[];
  onClose: () => void;
  onSaved: (q: Quote) => void;
}) {
  const [today] = useState(() => toISODate(new Date()));
  const [source, setSource] = useState(
    quote?.clientId ? `c:${quote.clientId}` : quote?.leadId ? `l:${quote.leadId}` : ""
  );
  const [recipientName, setRecipientName] = useState(quote?.recipientName ?? "");
  const [recipientCompany, setRecipientCompany] = useState(quote?.recipientCompany ?? "");
  const [recipientEmail, setRecipientEmail] = useState(quote?.recipientEmail ?? "");
  const [date, setDate] = useState(quote?.date ?? today);
  const [validUntil, setValidUntil] = useState(quote?.validUntil ?? addDays(today, 15));
  const [items, setItems] = useState<ItemDraft[]>(
    (quote?.items ?? [])
      .filter((i): i is QuoteItem => !!i)
      .map((i) => ({
        description: i.description,
        detail: i.detail ?? "",
        quantity: String(i.quantity),
        unitPrice: String(i.unitPrice),
        billing: i.billing ?? "unico",
      }))
  );
  const [discount, setDiscount] = useState(quote?.discount ? String(quote.discount) : "");
  const [includeTax, setIncludeTax] = useState(!!quote?.includeTax);
  const [notes, setNotes] = useState(
    quote?.notes ?? "Precios en pesos mexicanos. Los servicios mensuales se cobran por adelantado."
  );
  const [status, setStatus] = useState(quote?.status ?? "borrador");
  const [saving, setSaving] = useState(false);

  function pickSource(value: string) {
    setSource(value);
    if (value.startsWith("c:")) {
      const c = clients.find((x) => x.id === value.slice(2));
      if (c) {
        setRecipientName(c.contactName ?? c.name);
        setRecipientCompany(c.name);
        setRecipientEmail(c.email ?? "");
      }
    } else if (value.startsWith("l:")) {
      const l = leads.find((x) => x.id === value.slice(2));
      if (l) {
        setRecipientName(l.name);
        setRecipientCompany(l.company ?? "");
        setRecipientEmail(l.email);
      }
    }
  }

  function addPackage(id: string) {
    const p = packages.find((x) => x.id === id);
    if (!p) return;
    setItems((prev) => [
      ...prev,
      {
        description: p.name,
        detail: [p.description, ...(p.includes ?? [])].filter(Boolean).join(" · "),
        quantity: "1",
        unitPrice: String(p.price),
        billing: p.billing,
      },
    ]);
  }

  function setItem(i: number, key: keyof ItemDraft, value: string) {
    setItems((prev) => prev.map((it, j) => (j === i ? { ...it, [key]: value } : it)));
  }

  const t = totals(items, Number(discount || 0), includeTax);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (items.length === 0) {
      alert("Agrega al menos un concepto.");
      return;
    }
    setSaving(true);
    const payload = {
      date,
      validUntil: validUntil || null,
      clientId: source.startsWith("c:") ? source.slice(2) : null,
      leadId: source.startsWith("l:") ? source.slice(2) : null,
      recipientName: recipientName.trim(),
      recipientCompany: recipientCompany.trim() || null,
      recipientEmail: recipientEmail.trim() || null,
      items: items.map((it) => ({
        description: it.description.trim(),
        detail: it.detail.trim() || null,
        quantity: Number(it.quantity || 0),
        unitPrice: Number(it.unitPrice || 0),
        billing: it.billing,
      })),
      discount: discount ? Number(discount) : null,
      includeTax,
      notes: notes.trim() || null,
      status,
    };
    try {
      const res = quote
        ? await adminClient.models.Quote.update({ id: quote.id, ...payload })
        : await adminClient.models.Quote.create({ ...payload, number: nextNumber(quotes) });
      if (res.errors) throw res.errors;
      if (res.data) onSaved(res.data);
    } catch (err) {
      alert("Error al guardar: " + errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal wide title={quote ? `Editar ${quote.number}` : "Nueva cotización"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Para" className="sm:col-span-2">
            <select value={source} onChange={(e) => pickSource(e.target.value)} className={inputClass}>
              <option value="">Escribir datos a mano</option>
              {leads.length > 0 && (
                <optgroup label="Leads">
                  {leads.map((l) => (
                    <option key={l.id} value={`l:${l.id}`}>
                      {l.name}
                      {l.company ? ` (${l.company})` : ""}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Clientes">
                {clients.map((c) => (
                  <option key={c.id} value={`c:${c.id}`}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </Field>
          <Field label="Nombre *">
            <input required value={recipientName} onChange={(e) => setRecipientName(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Empresa / marca">
            <input value={recipientCompany} onChange={(e) => setRecipientCompany(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Correo">
            <input type="email" value={recipientEmail} onChange={(e) => setRecipientEmail(e.target.value)} className={inputClass} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Fecha">
              <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Válida hasta">
              <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className={inputClass} />
            </Field>
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[11px] uppercase tracking-wider text-ink/50">Conceptos</p>
            <div className="flex gap-2">
              {packages.length > 0 && (
                <select
                  value=""
                  onChange={(e) => addPackage(e.target.value)}
                  className="rounded-sm border border-ink/15 bg-paper px-2 py-1 text-xs"
                >
                  <option value="">+ Agregar paquete del catálogo</option>
                  {packages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {money(p.price)}
                      {p.billing === "mensual" ? "/mes" : ""}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() =>
                  setItems((prev) => [
                    ...prev,
                    { description: "", detail: "", quantity: "1", unitPrice: "", billing: "unico" },
                  ])
                }
                className="rounded-sm border border-ink/15 px-2 py-1 text-xs text-ink/70 hover:bg-ink/5"
              >
                + Concepto libre
              </button>
            </div>
          </div>
          <div className="mt-2 space-y-3">
            {items.length === 0 && (
              <p className="rounded-sm border border-dashed border-ink/15 p-4 text-center text-xs text-ink/40">
                Agrega paquetes o conceptos.
              </p>
            )}
            {items.map((it, i) => (
              <div key={i} className="rounded-sm border border-ink/10 bg-paper p-3">
                <div className="flex gap-2">
                  <input
                    required
                    placeholder="Concepto"
                    value={it.description}
                    onChange={(e) => setItem(i, "description", e.target.value)}
                    className={`${inputClass} mt-0 flex-1 bg-card font-medium`}
                  />
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((_, j) => j !== i))}
                    aria-label="Quitar concepto"
                    className="rounded p-2 text-ink/40 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <textarea
                  rows={2}
                  placeholder="Detalle (opcional)"
                  value={it.detail}
                  onChange={(e) => setItem(i, "detail", e.target.value)}
                  className={`${inputClass} bg-card text-xs`}
                />
                <div className="mt-2 grid grid-cols-3 gap-2">
                  <Field label="Cantidad">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={it.quantity}
                      onChange={(e) => setItem(i, "quantity", e.target.value)}
                      className={`${inputClass} bg-card`}
                    />
                  </Field>
                  <Field label="Precio unitario">
                    <input
                      required
                      type="number"
                      min="0"
                      step="any"
                      value={it.unitPrice}
                      onChange={(e) => setItem(i, "unitPrice", e.target.value)}
                      className={`${inputClass} bg-card`}
                    />
                  </Field>
                  <Field label="Cobro">
                    <select
                      value={it.billing}
                      onChange={(e) => setItem(i, "billing", e.target.value)}
                      className={`${inputClass} bg-card`}
                    >
                      {BILLING.map((b) => (
                        <option key={b.value} value={b.value}>
                          {b.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-3">
            <Field label="Descuento (MXN)">
              <input
                type="number"
                min="0"
                step="any"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className={inputClass}
              />
            </Field>
            <label className="flex items-center gap-2 text-sm text-ink/70">
              <input type="checkbox" checked={includeTax} onChange={(e) => setIncludeTax(e.target.checked)} />
              Sumar IVA (16%)
            </label>
            <Field label="Estado">
              <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass}>
                {QUOTE_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="rounded-sm bg-paper p-4 text-sm">
            {t.once > 0 && (
              <p className="flex justify-between">
                <span className="text-ink/60">Pago único</span>
                <b>{money(t.totalOnce)}</b>
              </p>
            )}
            {t.monthly > 0 && (
              <p className="flex justify-between">
                <span className="text-ink/60">Mensual</span>
                <b>{money(t.totalMonthly)}</b>
              </p>
            )}
            {includeTax && <p className="mt-1 text-xs text-ink/40">Incluye IVA</p>}
          </div>
        </div>

        <Field label="Condiciones / notas">
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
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

// ---------------- Cotización: vista / PDF ----------------

function QuoteView({
  quote,
  onBack,
  onEdit,
  onChanged,
}: {
  quote: Quote;
  onBack: () => void;
  onEdit: () => void;
  onChanged: () => void;
}) {
  const items = useMemo(() => (quote.items ?? []).filter((i): i is QuoteItem => !!i), [quote.items]);
  const t = totals(items, quote.discount ?? 0, !!quote.includeTax);
  const [sending, setSending] = useState(false);

  async function setStatus(status: string) {
    const { errors } = await adminClient.models.Quote.update({ id: quote.id, status });
    if (errors) alert("Error: " + errorMessage(errors));
    onChanged();
  }

  async function handleDelete() {
    if (!confirm(`¿Eliminar la cotización ${quote.number}? No se puede deshacer.`)) return;
    const { errors } = await adminClient.models.Quote.delete({ id: quote.id });
    if (errors) alert("Error al eliminar: " + errorMessage(errors));
    else onBack();
  }

  async function sendByEmail() {
    const to = prompt("¿A qué correo se envía?", quote.recipientEmail ?? "");
    if (!to) return;
    const lines = items.map(
      (it) =>
        `• ${it.description}${it.quantity !== 1 ? ` x${it.quantity}` : ""}: ${money(it.quantity * it.unitPrice)}${
          it.billing === "mensual" ? " al mes" : ""
        }`
    );
    const body =
      `Hola ${quote.recipientName.split(" ")[0]},\n\n` +
      `Gracias por tu interés en Simetría. Esta es nuestra propuesta ${quote.number}:\n\n` +
      lines.join("\n") +
      "\n\n" +
      (t.totalOnce > 0 ? `Total pago único: ${money(t.totalOnce)}\n` : "") +
      (t.totalMonthly > 0 ? `Total mensual: ${money(t.totalMonthly)}\n` : "") +
      (quote.includeTax ? "(Incluye IVA)\n" : "") +
      (quote.validUntil ? `\nVigencia: hasta el ${formatDate(quote.validUntil)}.\n` : "") +
      (quote.notes ? `\n${quote.notes}\n` : "") +
      `\nSi tienes dudas o quieres ajustar algo, solo responde este correo.\n\nEquipo Simetría`;
    if (!confirm(`Se enviará este correo a ${to}:\n\n${body.slice(0, 600)}${body.length > 600 ? "..." : ""}`)) return;
    setSending(true);
    try {
      const { errors } = await adminClient.mutations.sendEmail({
        to,
        subject: `Propuesta ${quote.number} · Simetría`,
        body,
      });
      if (errors) throw errors;
      if (quote.status === "borrador") await setStatus("enviada");
      alert("Cotización enviada.");
    } catch (err) {
      alert("No se pudo enviar: " + errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button onClick={onBack} className="flex items-center gap-1 text-sm text-ink/60 hover:text-ink">
          <ArrowLeft size={16} /> Cotizaciones
        </button>
        <div className="flex flex-wrap gap-2">
          <select
            value={quote.status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-full border border-ink/15 bg-card px-3 py-1.5 text-xs"
            aria-label="Estado"
          >
            {QUOTE_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <Button variant="ghost" onClick={onEdit}>
            Editar
          </Button>
          <Button variant="ghost" onClick={sendByEmail} disabled={sending}>
            <span className="flex items-center gap-1">
              <Mail size={14} /> {sending ? "Enviando..." : "Enviar"}
            </span>
          </Button>
          <Button onClick={() => window.print()}>
            <span className="flex items-center gap-1">
              <Printer size={14} /> Descargar PDF
            </span>
          </Button>
          <Button variant="danger" onClick={handleDelete}>
            Eliminar
          </Button>
        </div>
      </div>
      <p className="mt-2 text-xs text-ink/40 print:hidden">
        Para el PDF: en la ventana de impresión elige “Guardar como PDF”. El correo manda el resumen en texto; si
        quieres mandar el PDF, descárgalo y adjúntalo tú.
      </p>

      <article className="mx-auto mt-6 max-w-3xl rounded-sm border border-ink/10 bg-white p-10 text-ink shadow-sm print:mt-0 print:border-0 print:p-0 print:shadow-none">
        <header className="flex items-start justify-between border-b border-ink/10 pb-6">
          <div>
            <p className="font-display text-2xl font-bold tracking-tight">
              SIMETRÍA<span className="text-azul">.</span>
            </p>
            <p className="mt-1 text-xs text-ink/50">Marketing, fotografía y desarrollo web</p>
            <p className="text-xs text-ink/50">simetria-agencia.com</p>
          </div>
          <div className="text-right">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink/50">Cotización</p>
            <p className="font-display text-xl font-bold">{quote.number}</p>
            <p className="text-xs text-ink/60">{formatDate(quote.date)}</p>
            {quote.validUntil && <p className="text-xs text-ink/60">Válida hasta {formatDate(quote.validUntil)}</p>}
          </div>
        </header>

        <section className="mt-6">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink/50">Para</p>
          <p className="font-display text-lg font-bold">{quote.recipientCompany || quote.recipientName}</p>
          {quote.recipientCompany && <p className="text-sm text-ink/70">{quote.recipientName}</p>}
          {quote.recipientEmail && <p className="text-sm text-ink/70">{quote.recipientEmail}</p>}
        </section>

        <table className="mt-8 w-full text-sm">
          <thead>
            <tr className="border-b border-ink/20 text-left font-mono text-[10px] uppercase tracking-wider text-ink/50">
              <th className="py-2">Concepto</th>
              <th className="py-2 text-right">Cant.</th>
              <th className="py-2 text-right">Precio</th>
              <th className="py-2 text-right">Importe</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={i} className="break-inside-avoid border-b border-ink/10 align-top">
                <td className="py-3 pr-4">
                  <p className="font-medium">{it.description}</p>
                  {it.detail && <p className="mt-0.5 text-xs text-ink/60">{it.detail}</p>}
                  <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-ink/40">
                    {labelOf(BILLING, it.billing ?? "unico")}
                  </p>
                </td>
                <td className="py-3 text-right">{it.quantity}</td>
                <td className="py-3 text-right">{money(it.unitPrice)}</td>
                <td className="py-3 text-right font-medium">
                  {money(it.quantity * it.unitPrice)}
                  {it.billing === "mensual" && <span className="text-xs text-ink/50">/mes</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <section className="ml-auto mt-6 w-full max-w-xs space-y-1 text-sm">
          {(quote.discount ?? 0) > 0 && (
            <p className="flex justify-between text-ink/60">
              <span>Descuento</span>
              <span>-{money(quote.discount)}</span>
            </p>
          )}
          {t.once > 0 && (
            <>
              {quote.includeTax && (
                <p className="flex justify-between text-ink/60">
                  <span>IVA pago único</span>
                  <span>{money(t.taxOnce)}</span>
                </p>
              )}
              <p className="flex justify-between border-t border-ink/20 pt-2 font-display text-lg font-bold">
                <span>Pago único</span>
                <span>{money(t.totalOnce)}</span>
              </p>
            </>
          )}
          {t.monthly > 0 && (
            <>
              {quote.includeTax && (
                <p className="flex justify-between text-ink/60">
                  <span>IVA mensual</span>
                  <span>{money(t.taxMonthly)}</span>
                </p>
              )}
              <p className="flex justify-between border-t border-ink/20 pt-2 font-display text-lg font-bold">
                <span>Mensual</span>
                <span>{money(t.totalMonthly)}</span>
              </p>
            </>
          )}
          {!quote.includeTax && <p className="text-right text-xs text-ink/40">Precios sin IVA</p>}
        </section>

        {quote.notes && (
          <section className="mt-8 break-inside-avoid border-t border-ink/10 pt-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-ink/50">Condiciones</p>
            <p className="mt-1 whitespace-pre-line text-sm text-ink/70">{quote.notes}</p>
          </section>
        )}

        <footer className="mt-10 text-center font-mono text-[10px] uppercase tracking-wider text-ink/40">
          Gracias por considerar a Simetría
        </footer>
      </article>
    </>
  );
}
