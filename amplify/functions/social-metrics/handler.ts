import { createHmac, timingSafeEqual } from "node:crypto";
import type { AppSyncResolverEvent, LambdaFunctionURLEvent, LambdaFunctionURLResult } from "aws-lambda";
import { Amplify } from "aws-amplify";
import { generateClient } from "aws-amplify/data";
import { getAmplifyDataClientConfig } from "@aws-amplify/backend/function/runtime";
import { GetParameterCommand, ParameterNotFound, PutParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { env } from "$amplify/env/social-metrics";
import type { Schema } from "../../data/resource";

const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env);
Amplify.configure(resourceConfig, libraryOptions);
const db = generateClient<Schema>();
const ssm = new SSMClient({});

/** Todos los parámetros viven bajo este prefijo en SSM Parameter Store. */
const PREFIX = "/simetria/social";
const GRAPH = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v25.0"}`;
const TIKTOK_API = "https://open.tiktokapis.com/v2";
const TIKTOK_SCOPES = "user.info.basic,user.info.stats,video.list";

type Metrics = {
  followersEnd?: number | null;
  reach?: number | null;
  impressions?: number | null;
  interactions?: number | null;
  profileVisits?: number | null;
};
type SyncResult = {
  network: string;
  accountName?: string | null;
  metrics?: Metrics;
  notes?: string[];
  error?: string;
};
type TikTokTokens = {
  access_token: string;
  refresh_token: string;
  open_id: string;
  expires_at: number; // ms
  refresh_expires_at: number; // ms
};

class UserError extends Error {}

// ---------------- SSM ----------------

async function getParam(name: string): Promise<string | null> {
  try {
    const res = await ssm.send(new GetParameterCommand({ Name: `${PREFIX}/${name}`, WithDecryption: true }));
    const v = res.Parameter?.Value?.trim();
    return v && !v.startsWith("PENDIENTE") ? v : null;
  } catch (err) {
    if (err instanceof ParameterNotFound || (err as Error).name === "ParameterNotFound") return null;
    throw err;
  }
}

async function putParam(name: string, value: string) {
  await ssm.send(
    new PutParameterCommand({ Name: `${PREFIX}/${name}`, Value: value, Type: "SecureString", Overwrite: true })
  );
}

async function config() {
  const [metaToken, tiktokKey, tiktokSecret] = await Promise.all([
    getParam("META_ACCESS_TOKEN"),
    getParam("TIKTOK_CLIENT_KEY"),
    getParam("TIKTOK_CLIENT_SECRET"),
  ]);
  return { metaToken, tiktokKey, tiktokSecret };
}

// ---------------- Fechas ----------------

/** Inicio y fin (unix, segundos) de un mes en hora de Sonora (UTC-7, sin horario de verano). */
function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  if (!y || !m) throw new UserError("Mes inválido");
  const start = Date.UTC(y, m - 1, 1, 7) / 1000;
  const end = Math.min(Date.UTC(y, m, 1, 7) / 1000, Math.floor(Date.now() / 1000));
  if (end <= start) throw new UserError("Ese mes todavía no empieza");
  return { start, end };
}

/** Parte un rango en tramos de máximo 30 días (límite de las APIs de Meta). */
function chunks(start: number, end: number) {
  const out: [number, number][] = [];
  const max = 30 * 86400;
  for (let s = start; s < end; s += max) out.push([s, Math.min(s + max, end)]);
  return out;
}

// ---------------- Meta ----------------

async function graph<T>(path: string, params: Record<string, string>, token: string): Promise<T> {
  const url = new URL(`${GRAPH}/${path}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  url.searchParams.set("access_token", token);
  const res = await fetch(url);
  const json = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok || json.error) throw new Error(json.error?.message ?? `Meta respondió ${res.status}`);
  return json;
}

type InsightsResponse = {
  data: { name: string; total_value?: { value?: number }; values?: { value?: number }[] }[];
};

/** Suma de una métrica de Instagram (total_value) en el rango; null si la API no la da. */
async function igMetric(igId: string, metric: string, start: number, end: number, token: string) {
  const parts = chunks(start, end);
  let total = 0;
  for (const [since, until] of parts) {
    const res = await graph<InsightsResponse>(
      `${igId}/insights`,
      { metric, period: "day", metric_type: "total_value", since: String(since), until: String(until) },
      token
    );
    total += res.data?.[0]?.total_value?.value ?? 0;
  }
  return { value: total, approx: parts.length > 1 };
}

/** Suma de los valores diarios de una métrica de página de Facebook. */
async function pageMetric(pageId: string, metric: string, start: number, end: number, token: string) {
  let total = 0;
  for (const [since, until] of chunks(start, end)) {
    const res = await graph<InsightsResponse>(
      `${pageId}/insights`,
      { metric, period: "day", since: String(since), until: String(until) },
      token
    );
    total += (res.data?.[0]?.values ?? []).reduce((s, v) => s + (v.value ?? 0), 0);
  }
  return total;
}

/** Prueba varias métricas en orden (Meta las renombra seguido) y regresa la primera que funcione. */
async function firstWorking(tries: (() => Promise<number>)[]): Promise<number | null> {
  for (const t of tries) {
    try {
      return await t();
    } catch {
      // siguiente opción
    }
  }
  return null;
}

async function syncInstagram(igId: string, month: string, token: string): Promise<SyncResult> {
  const { start, end } = monthRange(month);
  const notes: string[] = [];
  const profile = await graph<{ followers_count?: number; username?: string }>(
    igId,
    { fields: "followers_count,username" },
    token
  );
  const get = async (metric: string) => {
    try {
      const r = await igMetric(igId, metric, start, end, token);
      if (r.approx && metric === "reach") notes.push("Alcance aproximado (mes de 31 días)");
      return r.value;
    } catch {
      return null;
    }
  };
  const [reach, views, interactions, profileVisits] = await Promise.all([
    get("reach"),
    get("views"),
    get("total_interactions"),
    get("profile_views"),
  ]);
  return {
    network: "instagram",
    accountName: profile.username ? `@${profile.username}` : null,
    metrics: { followersEnd: profile.followers_count ?? null, reach, impressions: views, interactions, profileVisits },
    notes,
  };
}

async function syncFacebook(pageId: string, month: string, token: string): Promise<SyncResult> {
  const { start, end } = monthRange(month);
  // Las métricas de página piden el token de la página, que se obtiene con el token del sistema
  const page = await graph<{ followers_count?: number; name?: string; access_token?: string }>(
    pageId,
    { fields: "followers_count,name,access_token" },
    token
  );
  const pageToken = page.access_token ?? token;
  const m = (name: string) => () => pageMetric(pageId, name, start, end, pageToken);
  const [views, reach, interactions, profileVisits] = await Promise.all([
    firstWorking([m("page_media_view"), m("page_impressions")]),
    firstWorking([m("page_total_media_view_unique"), m("page_impressions_unique")]),
    firstWorking([m("page_post_engagements")]),
    firstWorking([m("page_views_total")]),
  ]);
  return {
    network: "facebook",
    accountName: page.name ?? null,
    metrics: { followersEnd: page.followers_count ?? null, reach, impressions: views, interactions, profileVisits },
  };
}

// ---------------- TikTok ----------------

async function tiktokToken(body: Record<string, string>) {
  const res = await fetch(`${TIKTOK_API}/oauth/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
  });
  const json = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    open_id?: string;
    expires_in?: number;
    refresh_expires_in?: number;
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !json.access_token) throw new Error(json.error_description || json.error || "TikTok rechazó el token");
  const now = Date.now();
  return {
    access_token: json.access_token,
    refresh_token: json.refresh_token ?? "",
    open_id: json.open_id ?? "",
    expires_at: now + (json.expires_in ?? 0) * 1000,
    refresh_expires_at: now + (json.refresh_expires_in ?? 0) * 1000,
  } satisfies TikTokTokens;
}

async function tiktokTokensFor(clientId: string, key: string, secret: string): Promise<TikTokTokens> {
  const raw = await getParam(`tiktok/${clientId}`);
  if (!raw) throw new UserError("La cuenta de TikTok no está conectada");
  let tokens = JSON.parse(raw) as TikTokTokens;
  if (tokens.expires_at < Date.now() + 60_000) {
    if (tokens.refresh_expires_at < Date.now()) throw new UserError("La conexión de TikTok venció: vuelve a conectarla");
    tokens = await tiktokToken({
      client_key: key,
      client_secret: secret,
      grant_type: "refresh_token",
      refresh_token: tokens.refresh_token,
    });
    await putParam(`tiktok/${clientId}`, JSON.stringify(tokens));
  }
  return tokens;
}

async function tiktokApi<T>(path: string, token: string, init?: { method?: string; body?: unknown }) {
  const res = await fetch(`${TIKTOK_API}/${path}`, {
    method: init?.method ?? "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const json = (await res.json()) as { data: T; error?: { code?: string; message?: string } };
  if (!res.ok || (json.error && json.error.code !== "ok")) throw new Error(json.error?.message || `TikTok respondió ${res.status}`);
  return json.data;
}

async function syncTikTok(clientId: string, month: string, key: string, secret: string): Promise<SyncResult> {
  const { start, end } = monthRange(month);
  const tokens = await tiktokTokensFor(clientId, key, secret);
  const info = await tiktokApi<{ user: { display_name?: string; follower_count?: number } }>(
    "user/info/?fields=open_id,display_name,follower_count,likes_count,video_count",
    tokens.access_token
  );
  // Videos publicados en el mes (la lista viene del más nuevo al más viejo)
  let views = 0;
  let interactions = 0;
  let count = 0;
  let cursor: number | undefined;
  for (let page = 0; page < 20; page++) {
    const data = await tiktokApi<{
      videos: { create_time: number; view_count?: number; like_count?: number; comment_count?: number; share_count?: number }[];
      cursor?: number;
      has_more?: boolean;
    }>("video/list/?fields=id,create_time,view_count,like_count,comment_count,share_count", tokens.access_token, {
      method: "POST",
      body: { max_count: 20, ...(cursor ? { cursor } : {}) },
    });
    let older = false;
    for (const v of data.videos ?? []) {
      if (v.create_time >= end) continue;
      if (v.create_time < start) {
        older = true;
        continue;
      }
      count++;
      views += v.view_count ?? 0;
      interactions += (v.like_count ?? 0) + (v.comment_count ?? 0) + (v.share_count ?? 0);
    }
    if (older || !data.has_more) break;
    cursor = data.cursor;
  }
  return {
    network: "tiktok",
    accountName: info.user?.display_name ?? null,
    metrics: {
      followersEnd: info.user?.follower_count ?? null,
      reach: null, // TikTok no da alcance por cuenta en esta API: se captura a mano
      impressions: views,
      interactions,
      profileVisits: null,
    },
    notes: [`${count} videos del mes; vistas e interacciones acumuladas de esos videos`],
  };
}

// ---------------- Estado OAuth de TikTok (firmado) ----------------

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function makeState(clientId: string, secret: string) {
  const payload = Buffer.from(JSON.stringify({ c: clientId, t: Date.now() })).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

function readState(state: string, secret: string): string {
  const [payload, sig] = state.split(".");
  if (!payload || !sig) throw new Error("Estado inválido");
  const expected = Buffer.from(sign(payload, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) throw new Error("Estado inválido");
  const { c, t } = JSON.parse(Buffer.from(payload, "base64url").toString()) as { c: string; t: number };
  if (Date.now() - t > 30 * 60_000) throw new Error("El enlace venció, vuelve a intentarlo");
  return c;
}

// ---------------- Acciones ----------------

async function listAccounts(clientId: string) {
  const all: Schema["SocialAccount"]["type"][] = [];
  let nextToken: string | null | undefined;
  do {
    const res = await db.models.SocialAccount.list({ filter: { clientId: { eq: clientId } }, nextToken });
    all.push(...res.data);
    nextToken = res.nextToken;
  } while (nextToken);
  return all;
}

async function sync(clientId: string, month: string) {
  const cfg = await config();
  const accounts = (await listAccounts(clientId)).filter((a) => a.enabled !== false);
  const results: SyncResult[] = [];
  const now = new Date().toISOString();

  for (const acc of accounts) {
    let result: SyncResult;
    try {
      if (acc.network === "instagram" || acc.network === "facebook") {
        if (!cfg.metaToken) throw new UserError("Meta no está configurado (falta META_ACCESS_TOKEN)");
        if (!acc.accountId) throw new UserError("Falta el ID de la cuenta");
        result =
          acc.network === "instagram"
            ? await syncInstagram(acc.accountId, month, cfg.metaToken)
            : await syncFacebook(acc.accountId, month, cfg.metaToken);
      } else if (acc.network === "tiktok") {
        if (!cfg.tiktokKey || !cfg.tiktokSecret) throw new UserError("TikTok no está configurado (faltan las llaves)");
        result = await syncTikTok(clientId, month, cfg.tiktokKey, cfg.tiktokSecret);
      } else {
        continue;
      }
      await db.models.SocialAccount.update({
        id: acc.id,
        lastSyncAt: now,
        lastError: null,
        accountName: result.accountName || acc.accountName,
      });
    } catch (err) {
      const message = (err as Error).message;
      result = { network: acc.network, accountName: acc.accountName, error: message };
      await db.models.SocialAccount.update({ id: acc.id, lastError: message.slice(0, 500) });
    }
    results.push(result);
  }

  return {
    ok: true,
    configured: { meta: !!cfg.metaToken, tiktok: !!(cfg.tiktokKey && cfg.tiktokSecret) },
    syncedAt: now,
    results,
  };
}

async function adminAction(args: { action: string; clientId?: string | null; redirectUri?: string | null }) {
  const cfg = await config();
  switch (args.action) {
    case "status":
      return { ok: true, configured: { meta: !!cfg.metaToken, tiktok: !!(cfg.tiktokKey && cfg.tiktokSecret) } };

    // Páginas de Facebook y cuentas de Instagram a las que tiene acceso el token de Meta
    case "metaAccounts": {
      if (!cfg.metaToken) throw new UserError("Meta no está configurado (falta META_ACCESS_TOKEN)");
      const res = await graph<{
        data: { id: string; name: string; instagram_business_account?: { id: string; username?: string } }[];
      }>("me/accounts", { fields: "id,name,instagram_business_account{id,username}", limit: "100" }, cfg.metaToken);
      return {
        ok: true,
        pages: (res.data ?? []).map((p) => ({
          pageId: p.id,
          pageName: p.name,
          igId: p.instagram_business_account?.id ?? null,
          igUsername: p.instagram_business_account?.username ?? null,
        })),
      };
    }

    // Link para que el cliente autorice su TikTok
    case "tiktokAuthUrl": {
      if (!cfg.tiktokKey || !cfg.tiktokSecret) throw new UserError("TikTok no está configurado (faltan las llaves)");
      if (!args.clientId) throw new UserError("Falta el cliente");
      const redirect = args.redirectUri ?? "";
      if (!/^https:\/\/[a-z0-9]+\.lambda-url\.[a-z0-9-]+\.on\.aws\/$/.test(redirect)) {
        throw new UserError("Falta la URL de regreso de TikTok (despliega el backend y vuelve a intentar)");
      }
      const url = new URL("https://www.tiktok.com/v2/auth/authorize/");
      url.searchParams.set("client_key", cfg.tiktokKey);
      url.searchParams.set("scope", TIKTOK_SCOPES);
      url.searchParams.set("response_type", "code");
      url.searchParams.set("redirect_uri", redirect);
      url.searchParams.set("state", makeState(args.clientId, cfg.tiktokSecret));
      return { ok: true, url: url.toString() };
    }
    default:
      throw new UserError(`Acción desconocida: ${args.action}`);
  }
}

/** Regreso de TikTok después de que el cliente autoriza (URL pública de la función). */
async function tiktokCallback(event: LambdaFunctionURLEvent): Promise<LambdaFunctionURLResult> {
  const site = process.env.SITE_URL || "https://simetria-agencia.com";
  const back = (clientId: string, status: string) => ({
    statusCode: 302,
    headers: { Location: `${site}/admin/reportes?cliente=${encodeURIComponent(clientId)}&tiktok=${status}` },
  });
  const q = event.queryStringParameters ?? {};
  const cfg = await config();
  if (!cfg.tiktokKey || !cfg.tiktokSecret || !q.state) return { statusCode: 400, body: "Solicitud inválida" };
  let clientId: string;
  try {
    clientId = readState(q.state, cfg.tiktokSecret);
  } catch {
    return { statusCode: 400, body: "Enlace inválido o vencido" };
  }
  if (q.error || !q.code) return back(clientId, "cancelado");
  try {
    const tokens = await tiktokToken({
      client_key: cfg.tiktokKey,
      client_secret: cfg.tiktokSecret,
      code: q.code,
      grant_type: "authorization_code",
      redirect_uri: `https://${event.requestContext.domainName}/`,
    });
    await putParam(`tiktok/${clientId}`, JSON.stringify(tokens));
    let name: string | null = null;
    try {
      const info = await tiktokApi<{ user: { display_name?: string } }>(
        "user/info/?fields=open_id,display_name",
        tokens.access_token
      );
      name = info.user?.display_name ?? null;
    } catch {
      // el nombre es opcional
    }
    const existing = (await listAccounts(clientId)).find((a) => a.network === "tiktok");
    const fields = { accountId: tokens.open_id, accountName: name, enabled: true, lastError: null };
    if (existing) await db.models.SocialAccount.update({ id: existing.id, ...fields });
    else await db.models.SocialAccount.create({ clientId, network: "tiktok", ...fields });
    return back(clientId, "ok");
  } catch (err) {
    console.error(err);
    return back(clientId, "error");
  }
}

type AppSyncArgs = { clientId?: string; month?: string; action?: string; redirectUri?: string };

export const handler = async (
  event: AppSyncResolverEvent<AppSyncArgs> | LambdaFunctionURLEvent
): Promise<unknown> => {
  // Llamada desde la URL pública (regreso de TikTok)
  if (!("info" in event)) {
    return tiktokCallback(event as LambdaFunctionURLEvent);
  }
  const ev = event as AppSyncResolverEvent<AppSyncArgs>;
  const args = ev.arguments ?? {};
  try {
    if (ev.info.fieldName === "socialSync") {
      if (!args.clientId || !args.month) throw new UserError("Faltan datos");
      return await sync(args.clientId, args.month);
    }
    return await adminAction({ action: args.action ?? "", clientId: args.clientId, redirectUri: args.redirectUri });
  } catch (err) {
    if (err instanceof UserError) return { ok: false, error: err.message };
    console.error(err);
    return { ok: false, error: (err as Error).message };
  }
};
