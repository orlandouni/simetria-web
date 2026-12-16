"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Mail, MessageCircle, Plus } from "lucide-react";
import { getUrl } from "aws-amplify/storage";
import {
  adminClient,
  errorMessage,
  listAll,
  listClients,
  type Client,
  type Payment,
} from "@/lib/admin/client";
import {
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  findOption,
  formatDate,
  labelOf,
  money,
  monthKey,
  monthLabel,
  paymentStatus,
  toISODate,
} from "@/lib/admin/constants";
import { Badge, Button, Empty, Field, Modal, PageHeader, Stat, inputClass } from "@/components/admin/ui";

type View = "mes" | "porcobrar";

export default function CobrosPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [month, setMonth] = useState(() => monthKey(new Date()));
  const [view, setView] = useState<View>("mes");
  const [clientFilter, setClientFilter] = useState("todos");
  const [today] = useState(() => toISODate(new Date()));
  const [editing, setEditing] = useState<Payment | "new" | null>(null);
  const [paying, setPaying] = useState<Payment | null>(null);
  const [reminding, setReminding] = useState<Payment | null>(null);
  const [generating, setGenerating] = useState(false);

  const load = useCallback(async () => {
    const [p, c] = await Promise.all([
      listAll((nextToken) => adminClient.models.Payment.list({ nextToken })),
      listClients(true),
    ]);
    setPayments(p.sort((a, b) => a.dueDate.localeCompare(b.dueDate)));
    setClients(c);
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  const visible = payments.filter((p) => {
    if (clientFilter !== "todos" && p.clientId !== clientFilter) return false;
    const st = paymentStatus(p, today);
    if (view === "porcobrar") return st === "pendiente" || st === "vencido";
    return p.dueDate.startsWith(month) || (p.paidDate ?? "").startsWith(month);
  });

  const collected = payments
    .filter((p) => p.status === "pagado" && (p.paidDate ?? "").startsWith(month))
    .reduce((s, p) => s + p.amount, 0);
  const expected = payments
    .filter((p) => p.dueDate.startsWith(month) && p.status !== "cancelado")
    .reduce((s, p) => s + p.amount, 0);
  const overdue = payments.filter((p) => paymentStatus(p, today) === "vencido");
  const overdueTotal = overdue.reduce((s, p) => s + p.amount, 0);
  const pendingTotal = payments
    .filter((p) => paymentStatus(p, today) === "pendiente")
    .reduce((s, p) => s + p.amount, 0);

  const activeWithFee = clients.filter((c) => (c.status ?? "activo") === "activo" && (c.monthlyFee ?? 0) > 0);
  const missing = activeWithFee.filter(
    (c) => !payments.some((p) => p.clientId === c.id && p.period === month)
  );

  function shiftMonth(delta: number) {
    const [y, m] = month.split("-").map(Number);
    setMonth(monthKey(new Date(y, m - 1 + delta, 1)));
  }

  async function generateMonth() {
    if (missing.length === 0) return;
    if (
      !confirm(
        `Se crearán ${missing.length} cobro(s) de mensualidad para ${monthLabel(month)}:\n\n` +
          missing.map((c) => `• ${c.name}: ${money(c.monthlyFee)}`).join("\n")
      )
    )
      return;
    setGenerating(true);
    try {
      const [y, m] = month.split("-").map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      for (const c of missing) {
        const day = Math.min(Math.max(c.billingDay ?? 1, 1), lastDay);
        const { errors } = await adminClient.models.Payment.create({
          clientId: c.id,
          concept: `Mensualidad ${monthLabel(month).toLowerCase()}`,
          period: month,
          amount: c.monthlyFee ?? 0,
          dueDate: `${month}-${String(day).padStart(2, "0")}`,
          status: "pendiente",
        });
        if (errors) throw errors;
      }
      await load();
    } catch (err) {
      alert("Error al generar cobros: " + errorMessage(err));
    } finally {
      setGenerating(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Cobros"
        subtitle="Mensualidades, pagos recibidos y recordatorios."
        actions={
          <>
            {missing.length > 0 && (
              <Button variant="ghost" onClick={generateMonth} disabled={generating}>
                {generating ? "Generando..." : `Generar mensualidades (${missing.length})`}
              </Button>
            )}
            <Button onClick={() => setEditing("new")}>
              <span className="flex items-center gap-1">
                <Plus size={14} /> Nuevo cobro
              </span>
            </Button>
          </>
        }
      />

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={`Cobrado en ${monthLabel(month).split(" ")[0].toLowerCase()}`} value={money(collected)} />
        <Stat label="Esperado del mes" value={money(expected)} hint="Cobros con vencimiento este mes" />
        <Stat label="Pendiente" value={money(pendingTotal)} hint="Todavía no vence" />
        <Stat
          label="Vencido"
          value={<span className={overdueTotal > 0 ? "text-red-600" : ""}>{money(overdueTotal)}</span>}
          hint={`${overdue.length} cobro(s) atrasados`}
        />
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="flex rounded-full border border-ink/15 p-0.5">
          {(
            [
              ["mes", "Por mes"],
              ["porcobrar", "Todo lo pendiente"],
            ] as [View, string][]
          ).map(([v, label]) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`rounded-full px-3 py-1 text-xs ${view === v ? "bg-ink text-paper" : "text-ink/60"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {view === "mes" && (
          <div className="flex items-center gap-1">
            <button onClick={() => shiftMonth(-1)} aria-label="Mes anterior" className="rounded p-2 hover:bg-ink/5">
              <ChevronLeft size={18} />
            </button>
            <span className="min-w-40 text-center font-display font-bold text-ink">{monthLabel(month)}</span>
            <button onClick={() => shiftMonth(1)} aria-label="Mes siguiente" className="rounded p-2 hover:bg-ink/5">
              <ChevronRight size={18} />
            </button>
          </div>
        )}
        <select
          value={clientFilter}
          onChange={(e) => setClientFilter(e.target.value)}
          className={`${inputClass} mt-0 w-auto`}
        >
          <option value="todos">Todos los clientes</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <Empty>Cargando cobros...</Empty>
      ) : visible.length === 0 ? (
        <Empty>
          {view === "mes" && missing.length > 0
            ? `No hay cobros este mes. Usa "Generar mensualidades" para crearlos.`
            : "No hay cobros aquí."}
        </Empty>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-sm border border-ink/10 bg-card">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-ink/10 text-left font-mono text-[10px] uppercase tracking-wider text-ink/40">
                <th className="px-4 py-2">Cliente</th>
                <th className="px-4 py-2">Concepto</th>
                <th className="px-4 py-2 text-right">Monto</th>
                <th className="px-4 py-2">Vence</th>
                <th className="px-4 py-2">Estado</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/10">
              {visible.map((p) => {
                const st = paymentStatus(p, today);
                const client = clientById.get(p.clientId);
                return (
                  <tr key={p.id} className="hover:bg-paper/60">
                    <td className="px-4 py-3 font-medium text-ink">{client?.name ?? "—"}</td>
                    <td className="px-4 py-3 text-ink/70">
                      {p.concept}
                      {p.status === "pagado" && (
                        <span className="block text-xs text-ink/40">
                          Pagado {formatDate(p.paidDate)}
                          {p.method ? ` · ${labelOf(PAYMENT_METHODS, p.method)}` : ""}
                          {p.reference ? ` · ${p.reference}` : ""}
                        </span>
                      )}
                      {p.receiptPath && (
                        <button
                          onClick={async () => {
                            const { url } = await getUrl({ path: p.receiptPath! });
                            window.open(url.toString(), "_blank");
                          }}
                          className="block text-xs font-semibold text-emerald-700 hover:underline"
                        >
                          Ver comprobante del cliente
                          {p.receiptAt ? ` (${new Date(p.receiptAt).toLocaleDateString("es-MX")})` : ""}
                          {p.receiptNote ? `: ${p.receiptNote}` : ""}
                        </button>
                      )}
                      {p.lastReminderAt && p.status !== "pagado" && (
                        <span className="block text-xs text-ink/40">
                          Recordatorio enviado {new Date(p.lastReminderAt).toLocaleDateString("es-MX")}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-ink">{money(p.amount)}</td>
                    <td className="px-4 py-3 text-ink/70">{formatDate(p.dueDate)}</td>
                    <td className="px-4 py-3">
                      <Badge option={findOption(PAYMENT_STATUSES, st)} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        {(st === "pendiente" || st === "vencido") && (
                          <>
                            <button
                              onClick={() => setReminding(p)}
                              title="Enviar recordatorio"
                              aria-label="Enviar recordatorio"
                              className="rounded p-1.5 text-ink/50 hover:bg-ink/5 hover:text-azul"
                            >
                              <Mail size={15} />
                            </button>
                            <Button variant="ghost" className="px-3 py-1" onClick={() => setPaying(p)}>
                              Marcar pagado
                            </Button>
                          </>
                        )}
                        <Button variant="ghost" className="px-3 py-1" onClick={() => setEditing(p)}>
                          Editar
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <PaymentModal
          payment={editing === "new" ? undefined : editing}
          clients={clients}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await load();
          }}
        />
      )}
      {paying && (
        <PaidModal
          payment={paying}
          onClose={() => setPaying(null)}
          onSaved={async () => {
            setPaying(null);
            await load();
          }}
        />
      )}
      {reminding && (
        <ReminderModal
          payment={reminding}
          client={clientById.get(reminding.clientId)}
          overdue={paymentStatus(reminding, today) === "vencido"}
          onClose={() => setReminding(null)}
          onSent={async () => {
            setReminding(null);
            await load();
          }}
        />
      )}
    </>
  );
}

function PaymentModal({
  payment,
  clients,
  onClose,
  onSaved,
}: {
  payment?: Payment;
  clients: Client[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [clientId, setClientId] = useState(payment?.clientId ?? "");
  const [concept, setConcept] = useState(payment?.concept ?? "");
  const [amount, setAmount] = useState(payment ? String(payment.amount) : "");
  const [dueDate, setDueDate] = useState(payment?.dueDate ?? toISODate(new Date()));
  const [status, setStatus] = useState(payment?.status ?? "pendiente");
  const [notes, setNotes] = useState(payment?.notes ?? "");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const payload = {
      clientId,
      concept: concept.trim(),
      amount: Number(amount),
      dueDate,
      status,
      notes: notes.trim() || null,
    };
    try {
      const res = payment
        ? await adminClient.models.Payment.update({ id: payment.id, ...payload })
        : await adminClient.models.Payment.create(payload);
      if (res.errors) throw res.errors;
      onSaved();
    } catch (err) {
      alert("Error al guardar: " + errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!payment || !confirm(`¿Eliminar el cobro "${payment.concept}"? No se puede deshacer.`)) return;
    const { errors } = await adminClient.models.Payment.delete({ id: payment.id });
    if (errors) alert("Error al eliminar: " + errorMessage(errors));
    else onSaved();
  }

  return (
    <Modal title={payment ? "Editar cobro" : "Nuevo cobro"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Cliente *">
          <select required value={clientId} onChange={(e) => setClientId(e.target.value)} className={inputClass}>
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
        <Field label="Concepto *">
          <input
            required
            value={concept}
            placeholder="Ej. Fotoshoot de producto, anticipo página web..."
            onChange={(e) => setConcept(e.target.value)}
            className={inputClass}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Monto (MXN) *">
            <input
              required
              type="number"
              min="0"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Vence *">
            <input required type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Estado">
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass}>
              {PAYMENT_STATUSES.filter((s) => s.value !== "vencido").map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Notas">
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
        </Field>
        <div className="flex justify-between gap-2">
          <div>
            {payment && (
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

function PaidModal({
  payment,
  onClose,
  onSaved,
}: {
  payment: Payment;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [paidDate, setPaidDate] = useState(toISODate(new Date()));
  const [method, setMethod] = useState("transferencia");
  const [reference, setReference] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const { errors } = await adminClient.models.Payment.update({
      id: payment.id,
      status: "pagado",
      paidDate,
      method,
      reference: reference.trim() || null,
    });
    setSaving(false);
    if (errors) alert("Error: " + errorMessage(errors));
    else onSaved();
  }

  return (
    <Modal title={`Registrar pago: ${money(payment.amount)}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-sm text-ink/60">{payment.concept}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Fecha de pago">
            <input required type="date" value={paidDate} onChange={(e) => setPaidDate(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Método">
            <select value={method} onChange={(e) => setMethod(e.target.value)} className={inputClass}>
              {PAYMENT_METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Referencia / folio">
          <input value={reference} onChange={(e) => setReference(e.target.value)} className={inputClass} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Guardando..." : "Marcar como pagado"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ReminderModal({
  payment,
  client,
  overdue,
  onClose,
  onSent,
}: {
  payment: Payment;
  client?: Client;
  overdue: boolean;
  onClose: () => void;
  onSent: () => void;
}) {
  const greeting = client?.contactName ? `Hola ${client.contactName.split(" ")[0]}` : "Hola";
  const [to, setTo] = useState(client?.email ?? "");
  const [subject, setSubject] = useState(
    `${overdue ? "Pago pendiente" : "Recordatorio de pago"}: ${payment.concept}`
  );
  const [body, setBody] = useState(
    `${greeting}, ¿cómo estás?\n\n` +
      (overdue
        ? `Te escribimos para recordarte que el pago de "${payment.concept}" por ${money(payment.amount)} venció el ${formatDate(payment.dueDate)}.`
        : `Te recordamos que el pago de "${payment.concept}" por ${money(payment.amount)} vence el ${formatDate(payment.dueDate)}.`) +
      `\n\nSi ya lo realizaste, por favor ignora este mensaje o mándanos tu comprobante para registrarlo.\n\n¡Gracias!\nEquipo Simetría`
  );
  const [sending, setSending] = useState(false);

  const whatsappText = body.replace(/\n{2,}/g, "\n\n");
  const phone = client?.phone?.replace(/\D/g, "");

  async function markReminded() {
    await adminClient.models.Payment.update({ id: payment.id, lastReminderAt: new Date().toISOString() });
  }

  async function sendEmail() {
    if (!to.trim()) {
      alert("Escribe el correo del cliente.");
      return;
    }
    setSending(true);
    try {
      const { errors } = await adminClient.mutations.sendEmail({ to: to.trim(), subject, body });
      if (errors) throw errors;
      await markReminded();
      alert("Recordatorio enviado.");
      onSent();
    } catch (err) {
      alert("No se pudo enviar el correo: " + errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal wide title="Enviar recordatorio de pago" onClose={onClose}>
      <div className="space-y-4">
        <Field label="Para (correo)">
          <input value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Asunto">
          <input value={subject} onChange={(e) => setSubject(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Mensaje">
          <textarea rows={8} value={body} onChange={(e) => setBody(e.target.value)} className={inputClass} />
        </Field>
        <div className="flex flex-wrap justify-end gap-2">
          {phone && (
            <a
              href={`https://wa.me/${phone}?text=${encodeURIComponent(whatsappText)}`}
              target="_blank"
              rel="noreferrer"
              onClick={() => markReminded().then(onSent)}
              className="flex items-center gap-1 rounded-full border border-emerald-600 px-4 py-2 font-mono text-xs uppercase tracking-wider text-emerald-700 hover:bg-emerald-50"
            >
              <MessageCircle size={14} /> Abrir en WhatsApp
            </a>
          )}
          <Button onClick={sendEmail} disabled={sending}>
            <span className="flex items-center gap-1">
              <Mail size={14} /> {sending ? "Enviando..." : "Enviar correo"}
            </span>
          </Button>
        </div>
        {!phone && <p className="text-right text-xs text-ink/40">Agrega el teléfono del cliente para enviarlo por WhatsApp.</p>}
      </div>
    </Modal>
  );
}
