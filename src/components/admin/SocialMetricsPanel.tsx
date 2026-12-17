"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, PlugZap, RefreshCw, Trash2 } from "lucide-react";
import outputs from "../../../amplify_outputs.json";
import { adminClient, errorMessage, listAll, type Client, type SocialAccount } from "@/lib/admin/client";
import { NETWORKS, labelOf, monthLabel } from "@/lib/admin/constants";
import { Button, Card, Field, Modal, inputClass } from "@/components/admin/ui";

export type SyncedMetrics = {
  network: string;
  accountName?: string | null;
  metrics?: {
    followersEnd?: number | null;
    reach?: number | null;
    impressions?: number | null;
    interactions?: number | null;
    profileVisits?: number | null;
  };
  notes?: string[];
  error?: string;
};

type Configured = { meta: boolean; tiktok: boolean };

function parse<T>(value: unknown): T {
  return (typeof value === "string" ? JSON.parse(value) : value) as T;
}

/** URL pública de la función de métricas (a donde regresa TikTok). La escribe el deploy en amplify_outputs.json. */
const callbackUrl =
  ((outputs as { custom?: { socialCallbackUrl?: string } }).custom?.socialCallbackUrl as string | undefined) ?? "";

const AUTO_NETWORKS = ["instagram", "facebook", "tiktok"];

/**
 * Métricas automáticas en el reporte mensual. Si Meta/TikTok no están
 * configurados, solo avisa y el reporte se sigue capturando a mano.
 */
export default function SocialMetricsPanel({
  client,
  month,
  isAdmin,
  onResults,
}: {
  client: Client;
  month: string;
  isAdmin: boolean;
  onResults: (results: SyncedMetrics[], syncedAt: string) => void;
}) {
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [configured, setConfigured] = useState<Configured | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [messages, setMessages] = useState<string[]>([]);
  const [managing, setManaging] = useState(false);

  const load = useCallback(async () => {
    const acc = await listAll((nextToken) =>
      adminClient.models.SocialAccount.list({ filter: { clientId: { eq: client.id } }, nextToken })
    ).catch(() => [] as SocialAccount[]);
    setAccounts(acc);
  }, [client.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  useEffect(() => {
    if (!isAdmin) return;
    adminClient.mutations
      .socialAdmin({ action: "status" })
      .then(({ data }) => setConfigured(parse<{ configured?: Configured }>(data)?.configured ?? null))
      .catch(() => setConfigured(null));
  }, [isAdmin]);

  // Aviso al regresar de conectar TikTok
  useEffect(() => {
    const status = new URLSearchParams(window.location.search).get("tiktok");
    const text: Record<string, string> = {
      ok: "TikTok quedó conectado.",
      cancelado: "La conexión con TikTok se canceló.",
      error: "No se pudo conectar TikTok. Intenta de nuevo.",
    };
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (status && text[status]) setMessages([text[status]]);
  }, []);

  async function handleSync() {
    setSyncing(true);
    setMessages([]);
    try {
      const { data, errors } = await adminClient.mutations.socialSync({ clientId: client.id, month });
      if (errors) throw errors;
      const res = parse<{ ok: boolean; error?: string; configured?: Configured; syncedAt: string; results: SyncedMetrics[] }>(data);
      if (!res.ok) throw new Error(res.error);
      if (res.configured) setConfigured(res.configured);
      const msgs: string[] = [];
      for (const r of res.results) {
        const label = labelOf(NETWORKS, r.network);
        if (r.error) msgs.push(`${label}: ${r.error}`);
        else msgs.push(`${label}: listo${r.notes?.length ? ` (${r.notes.join("; ")})` : ""}`);
      }
      if (res.results.length === 0) msgs.push("Este cliente no tiene cuentas conectadas.");
      const ok = res.results.filter((r) => !r.error);
      if (ok.length > 0) {
        onResults(ok, res.syncedAt);
        msgs.push("Revisa los números y guarda el reporte. Lo que quedó vacío se captura a mano.");
      }
      setMessages(msgs);
      await load();
    } catch (err) {
      setMessages(["No se pudieron traer las métricas: " + errorMessage(err)]);
    } finally {
      setSyncing(false);
    }
  }

  const active = accounts.filter((a) => a.enabled !== false);
  const nothingConfigured = configured && !configured.meta && !configured.tiktok;

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display font-bold text-ink">Métricas automáticas</p>
        <div className="flex gap-2">
          {isAdmin && (
            <Button variant="ghost" className="px-3 py-1" onClick={() => setManaging(true)}>
              <span className="flex items-center gap-1">
                <PlugZap size={13} /> Cuentas
              </span>
            </Button>
          )}
          <Button
            className="px-3 py-1"
            onClick={handleSync}
            disabled={syncing || active.length === 0 || !!nothingConfigured}
          >
            <span className="flex items-center gap-1">
              <RefreshCw size={13} className={syncing ? "animate-spin" : ""} />
              {syncing ? "Trayendo..." : `Traer ${monthLabel(month)}`}
            </span>
          </Button>
        </div>
      </div>
      {nothingConfigured ? (
        <p className="mt-2 text-xs text-ink/50">
          La conexión con Meta y TikTok todavía no está activada. Mientras tanto, captura las métricas a mano
          abajo. (Para activarla, sigue README-metricas.md.)
        </p>
      ) : active.length === 0 ? (
        <p className="mt-2 text-xs text-ink/50">
          Este cliente no tiene cuentas conectadas.{isAdmin ? " Agrégalas en “Cuentas”." : ""} Captura a mano abajo.
        </p>
      ) : (
        <ul className="mt-2 space-y-1 text-xs text-ink/60">
          {active.map((a) => (
            <li key={a.id}>
              <b className="text-ink">{labelOf(NETWORKS, a.network)}</b> {a.accountName ?? a.accountId}
              {a.lastSyncAt && ` · última vez ${new Date(a.lastSyncAt).toLocaleDateString("es-MX")}`}
              {a.lastError && <span className="text-red-600"> · {a.lastError}</span>}
            </li>
          ))}
        </ul>
      )}
      {messages.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-sm bg-paper p-3 text-xs text-ink/70">
          {messages.map((m, i) => (
            <li key={i}>{m}</li>
          ))}
        </ul>
      )}
      {managing && (
        <AccountsModal
          client={client}
          accounts={accounts}
          configured={configured}
          onClose={() => setManaging(false)}
          onChanged={load}
        />
      )}
    </Card>
  );
}

type MetaPage = { pageId: string; pageName: string; igId: string | null; igUsername: string | null };

function AccountsModal({
  client,
  accounts,
  configured,
  onClose,
  onChanged,
}: {
  client: Client;
  accounts: SocialAccount[];
  configured: Configured | null;
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const [network, setNetwork] = useState("instagram");
  const [accountId, setAccountId] = useState("");
  const [accountName, setAccountName] = useState("");
  const [metaPages, setMetaPages] = useState<MetaPage[] | null>(null);
  const [tiktokUrl, setTiktokUrl] = useState("");
  const [busy, setBusy] = useState("");

  async function add(net: string, id: string, name: string) {
    const existing = accounts.find((a) => a.network === net);
    const fields = { accountId: id.trim(), accountName: name.trim() || null, enabled: true, lastError: null };
    const res = existing
      ? await adminClient.models.SocialAccount.update({ id: existing.id, ...fields })
      : await adminClient.models.SocialAccount.create({ clientId: client.id, network: net, ...fields });
    if (res.errors) throw res.errors;
    await onChanged();
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setBusy("add");
    try {
      await add(network, accountId, accountName);
      setAccountId("");
      setAccountName("");
    } catch (err) {
      alert("Error: " + errorMessage(err));
    } finally {
      setBusy("");
    }
  }

  async function searchMeta() {
    setBusy("meta");
    try {
      const { data, errors } = await adminClient.mutations.socialAdmin({ action: "metaAccounts" });
      if (errors) throw errors;
      const res = parse<{ ok: boolean; error?: string; pages?: MetaPage[] }>(data);
      if (!res.ok) throw new Error(res.error);
      setMetaPages(res.pages ?? []);
    } catch (err) {
      alert(errorMessage(err));
    } finally {
      setBusy("");
    }
  }

  async function tiktokLink() {
    setBusy("tiktok");
    try {
      const { data, errors } = await adminClient.mutations.socialAdmin({
        action: "tiktokAuthUrl",
        clientId: client.id,
        redirectUri: callbackUrl,
      });
      if (errors) throw errors;
      const res = parse<{ ok: boolean; error?: string; url?: string }>(data);
      if (!res.ok || !res.url) throw new Error(res.error);
      setTiktokUrl(res.url);
    } catch (err) {
      alert(errorMessage(err));
    } finally {
      setBusy("");
    }
  }

  async function removeAccount(a: SocialAccount) {
    if (!confirm(`¿Quitar ${labelOf(NETWORKS, a.network)} de ${client.name}? Los reportes guardados no cambian.`)) return;
    const { errors } = await adminClient.models.SocialAccount.delete({ id: a.id });
    if (errors) alert("Error: " + errorMessage(errors));
    else await onChanged();
  }

  return (
    <Modal wide title={`Cuentas de ${client.name}`} onClose={onClose}>
      <div className="space-y-6 text-sm">
        {configured && (
          <p className="text-xs text-ink/50">
            Meta: {configured.meta ? "activado" : "sin token"} · TikTok: {configured.tiktok ? "activado" : "sin llaves"}
          </p>
        )}

        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink/50">Conectadas</p>
          {accounts.length === 0 ? (
            <p className="mt-1 text-ink/50">Ninguna todavía.</p>
          ) : (
            <ul className="mt-1 divide-y divide-ink/10 rounded-sm border border-ink/10">
              {accounts.map((a) => (
                <li key={a.id} className="flex items-center gap-3 px-3 py-2">
                  <b className="w-24 text-ink">{labelOf(NETWORKS, a.network)}</b>
                  <span className="flex-1 text-ink/70">
                    {a.accountName ?? "—"} <span className="font-mono text-[11px] text-ink/40">{a.accountId}</span>
                  </span>
                  <button onClick={() => removeAccount(a)} aria-label="Quitar" className="text-ink/40 hover:text-red-600">
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink/50">Instagram y Facebook (Meta)</p>
          <p className="mt-1 text-xs text-ink/50">
            El cliente debe compartir su página y su Instagram con el Business Manager de Simetría. Luego búscalas aquí.
          </p>
          <Button variant="ghost" className="mt-2 px-3 py-1" onClick={searchMeta} disabled={busy === "meta"}>
            {busy === "meta" ? "Buscando..." : "Buscar cuentas en Meta"}
          </Button>
          {metaPages && (
            <ul className="mt-2 space-y-1">
              {metaPages.length === 0 && <li className="text-ink/50">El token no tiene acceso a ninguna página.</li>}
              {metaPages.map((p) => (
                <li key={p.pageId} className="flex flex-wrap items-center gap-2 rounded-sm bg-paper px-3 py-2">
                  <span className="flex-1">{p.pageName}</span>
                  <button
                    className="text-xs text-azul hover:underline"
                    onClick={() => add("facebook", p.pageId, p.pageName).catch((e) => alert(errorMessage(e)))}
                  >
                    Usar Facebook
                  </button>
                  {p.igId && (
                    <button
                      className="text-xs text-azul hover:underline"
                      onClick={() =>
                        add("instagram", p.igId!, p.igUsername ? `@${p.igUsername}` : "").catch((e) =>
                          alert(errorMessage(e))
                        )
                      }
                    >
                      Usar Instagram {p.igUsername ? `@${p.igUsername}` : ""}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink/50">TikTok</p>
          <p className="mt-1 text-xs text-ink/50">
            Genera el link y mándaselo al cliente: entra con su cuenta de TikTok y acepta. Vale 30 minutos.
          </p>
          <Button variant="ghost" className="mt-2 px-3 py-1" onClick={tiktokLink} disabled={busy === "tiktok"}>
            {busy === "tiktok" ? "Generando..." : "Generar link de conexión"}
          </Button>
          {tiktokUrl && (
            <div className="mt-2 flex items-center gap-2">
              <input readOnly value={tiktokUrl} className={`${inputClass} mt-0 font-mono text-[11px]`} />
              <button
                onClick={() => navigator.clipboard.writeText(tiktokUrl)}
                aria-label="Copiar link"
                className="rounded p-2 hover:bg-ink/5"
              >
                <Copy size={14} />
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleAdd} className="rounded-sm border border-dashed border-ink/15 p-3">
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink/50">Agregar a mano (por ID)</p>
          <div className="mt-2 grid gap-3 sm:grid-cols-3">
            <Field label="Red">
              <select value={network} onChange={(e) => setNetwork(e.target.value)} className={inputClass}>
                {NETWORKS.filter((n) => AUTO_NETWORKS.includes(n.value) && n.value !== "tiktok").map((n) => (
                  <option key={n.value} value={n.value}>
                    {n.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="ID de la cuenta *">
              <input required value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Nombre">
              <input value={accountName} onChange={(e) => setAccountName(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <div className="mt-3 flex justify-end">
            <Button type="submit" disabled={busy === "add"}>
              Agregar
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
