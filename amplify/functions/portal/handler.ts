import type { AppSyncIdentityCognito, AppSyncResolverEvent } from "aws-lambda";
import { Amplify } from "aws-amplify";
import { generateClient } from "aws-amplify/data";
import { getAmplifyDataClientConfig } from "@aws-amplify/backend/function/runtime";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "$amplify/env/portal";
import type { Schema } from "../../data/resource";

const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env);
Amplify.configure(resourceConfig, libraryOptions);
const db = generateClient<Schema>();
const s3 = new S3Client({});

type Args = { action?: string; id?: string | null; text?: string | null; extra?: string | null };
// Solo los campos del cliente que el portal necesita (los de dinero no se piden)
const CLIENT_FIELDS = ["id", "name", "contactName", "plan", "postsPerMonth"] as const;
type Client = { id: string; name: string; contactName?: string | null; plan?: string | null; postsPerMonth?: number | null };

class PortalError extends Error {}

async function listAll<T>(
  fetchPage: (nextToken?: string | null) => Promise<{ data: T[]; nextToken?: string | null }>
): Promise<T[]> {
  const all: T[] = [];
  let token: string | null | undefined;
  do {
    const res = await fetchPage(token);
    all.push(...res.data.filter(Boolean));
    token = res.nextToken;
  } while (token);
  return all;
}

async function signed(path: string): Promise<string | null> {
  const bucket = process.env.MEDIA_BUCKET;
  if (!bucket || !path) return null;
  try {
    return await getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: path }), { expiresIn: 3600 });
  } catch {
    return null;
  }
}

/** Link temporal que fuerza la descarga con el nombre original del archivo. */
async function signedDownload(path: string, name: string): Promise<string | null> {
  const bucket = process.env.MEDIA_BUCKET;
  if (!bucket || !path) return null;
  try {
    // Nombre en ASCII para navegadores viejos y el original (con acentos) codificado
    const ascii = name.normalize("NFD").replace(/[^\x20-\x7e]/g, "").replace(/["\\]/g, "_") || "foto";
    return await getSignedUrl(
      s3,
      new GetObjectCommand({
        Bucket: bucket,
        Key: path,
        ResponseContentDisposition: `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      }),
      { expiresIn: 3600 }
    );
  } catch {
    return null;
  }
}

async function getClient(id: string): Promise<Client | null> {
  const { data } = await db.models.Client.get({ id }, { selectionSet: CLIENT_FIELDS });
  return data ?? null;
}

/** Cliente ligado al usuario que hace la llamada, o null si todavía no se liga. */
async function clientOf(sub: string): Promise<Client | null> {
  const access = await listAll((nextToken) =>
    db.models.PortalAccess.list({ filter: { users: { contains: sub } }, nextToken })
  );
  const active = access.find((a) => a.enabled !== false);
  return active ? getClient(active.clientId) : null;
}

function today(): string {
  // Fecha local de México (UTC-7 / UTC-6). Suficiente para separar vencidos.
  return new Date(Date.now() - 6 * 3600 * 1000).toISOString().slice(0, 10);
}

async function getData(client: Client) {
  const [posts, payments, projects, tickets, galleries, reports, reportFiles, contracts] = await Promise.all([
    listAll((nextToken) =>
      db.models.ContentPost.list({ filter: { clientId: { eq: client.id } }, nextToken })
    ),
    listAll((nextToken) => db.models.Payment.list({ filter: { clientId: { eq: client.id } }, nextToken })),
    listAll((nextToken) =>
      db.models.Project.list({
        filter: { clientId: { eq: client.id } },
        selectionSet: ["id", "name", "kind", "status", "progress", "dueDate", "url", "stagingUrl", "visibleToClient"],
        nextToken,
      })
    ),
    listAll((nextToken) => db.models.Ticket.list({ filter: { clientId: { eq: client.id } }, nextToken })),
    listAll((nextToken) =>
      db.models.PhotoGallery.list({ filter: { clientId: { eq: client.id } }, nextToken })
    ),
    listAll((nextToken) =>
      db.models.MonthlyReport.list({ filter: { clientId: { eq: client.id } }, nextToken })
    ),
    listAll((nextToken) => db.models.ReportFile.list({ filter: { clientId: { eq: client.id } }, nextToken })),
    listAll((nextToken) => db.models.Contract.list({ filter: { clientId: { eq: client.id } }, nextToken })),
  ]);

  const t = today();
  const toApprove = posts
    .filter((p) => p.status === "aprobacion")
    .sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = posts
    .filter((p) => p.date >= t && ["programado", "publicado"].includes(p.status))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 20);

  const withImages = async (p: (typeof posts)[number]) => ({
    id: p.id,
    date: p.date,
    time: p.time,
    network: p.network,
    format: p.format,
    title: p.title,
    copy: p.copy,
    hashtags: p.hashtags,
    status: p.status,
    clientApproval: p.clientApproval,
    clientComment: p.clientComment,
    images: (
      await Promise.all(((p.assetPaths ?? []).filter(Boolean) as string[]).map((path) => signed(path)))
    ).filter(Boolean),
  });

  return {
    linked: true,
    client: { name: client.name, contactName: client.contactName, plan: client.plan },
    toApprove: await Promise.all(toApprove.map(withImages)),
    upcoming: upcoming.map((p) => ({
      id: p.id,
      date: p.date,
      time: p.time,
      network: p.network,
      format: p.format,
      title: p.title,
      status: p.status,
    })),
    payments: payments
      .filter((p) => p.status !== "cancelado")
      .sort((a, b) => b.dueDate.localeCompare(a.dueDate))
      .slice(0, 24)
      .map((p) => ({
        id: p.id,
        concept: p.concept,
        amount: p.amount,
        dueDate: p.dueDate,
        status: p.status === "pendiente" && p.dueDate < t ? "vencido" : p.status,
        paidDate: p.paidDate,
        hasReceipt: !!p.receiptPath,
      })),
    projects: projects
      .filter((p) => p.visibleToClient !== false)
      .map((p) => ({
        id: p.id,
        name: p.name,
        kind: p.kind,
        status: p.status,
        progress: p.progress,
        dueDate: p.dueDate,
        url: p.url,
        stagingUrl: p.stagingUrl,
      })),
    tickets: tickets
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((tk) => ({
        id: tk.id,
        title: tk.title,
        description: tk.description,
        status: tk.status,
        createdAt: tk.createdAt,
        comments: tk.comments ?? [],
      })),
    galleries: await Promise.all(
      galleries
        .filter((g) => g.status !== "borrador")
        .sort((a, b) => (b.shootDate ?? b.createdAt).localeCompare(a.shootDate ?? a.createdAt))
        .map(async (g) => {
          const photos = (g.photos ?? []).filter(Boolean) as Photo[];
          const first = photos[0];
          return {
            id: g.id,
            title: g.title,
            shootDate: g.shootDate,
            status: g.status,
            count: photos.length,
            selectedCount: photos.filter((p) => p.selected).length,
            cover: first ? await signed(first.previewPath || first.path) : null,
          };
        })
    ),
    // Reportes capturados en el panel (solo los que el equipo mostró)
    reports: reports
      .filter((r) => r.visibleToClient === true)
      .map((r) => {
        const monthPosts = posts.filter((p) => p.date.startsWith(r.month));
        const published = monthPosts.filter((p) => p.status === "publicado");
        const publishedByNetwork: Record<string, number> = {};
        for (const p of published) publishedByNetwork[p.network] = (publishedByNetwork[p.network] ?? 0) + 1;
        return {
          id: r.id,
          month: r.month,
          metrics: (r.metrics ?? []).filter(Boolean),
          highlights: r.highlights,
          recommendations: r.recommendations,
          published: published.length,
          planned: client.postsPerMonth ?? monthPosts.length,
          publishedByNetwork,
        };
      }),
    // Reportes en PDF, con links temporales para verlos y descargarlos
    reportFiles: await Promise.all(
      reportFiles
        .filter((f) => f.visibleToClient !== false && f.path.startsWith(`reportes/${client.id}/`))
        .map(async (f) => ({
          id: f.id,
          month: f.month,
          title: f.title,
          size: f.size,
          url: await signed(f.path),
          download: await signedDownload(f.path, f.fileName),
        }))
    ),
    contracts: await Promise.all(
      contracts
        .filter((c) => CONTRACT_VISIBLE.includes(c.status))
        .sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number))
        .map(async (c) => ({
          id: c.id,
          number: c.number,
          title: c.title,
          source: c.source,
          status: c.status,
          date: c.date,
          startDate: c.startDate,
          endDate: c.endDate,
          body: c.source === "formato" ? c.body : null,
          signerName: c.signerName,
          fileUrl: c.filePath ? await signedDownload(c.filePath, c.fileName || "contrato.pdf") : null,
          signedUrl: c.signedPath ? await signedDownload(c.signedPath, c.signedName || "contrato-firmado.pdf") : null,
          signedName: c.signedName,
        }))
    ),
    paymentInfo: process.env.PAYMENT_INFO ?? "",
  };
}

// Los borradores y cancelados no se muestran al cliente
const CONTRACT_VISIBLE = ["enviado", "firma_recibida", "firmado"];

type Photo = {
  path: string;
  previewPath?: string | null;
  name: string;
  size?: number | null;
  selected?: boolean | null;
  comment?: string | null;
};

/** Las fotos nuevas solo tienen versión ligera (JPG); las originales van en Drive. */
const isLight = (p: Photo) => p.path.includes("/previews/");

async function ownedGallery(client: Client, id?: string | null) {
  if (!id) throw new PortalError("Falta la galería");
  const { data } = await db.models.PhotoGallery.get({ id });
  if (!data || data.clientId !== client.id || data.status === "borrador") {
    throw new PortalError("Galería no encontrada");
  }
  return data;
}

/** Galería completa con links temporales (1 hora) para ver y descargar cada foto. */
async function getGallery(client: Client, id: string) {
  const g = await ownedGallery(client, id);
  const photos = (g.photos ?? []).filter(Boolean) as Photo[];
  return {
    id: g.id,
    title: g.title,
    shootDate: g.shootDate,
    description: g.description,
    status: g.status,
    maxSelections: g.maxSelections,
    downloadLink: g.downloadLink,
    clientComment: g.clientComment,
    photos: await Promise.all(
      photos.map(async (p) => ({
        path: p.path,
        name: p.name,
        size: p.size,
        selected: !!p.selected,
        comment: p.comment,
        preview: await signed(p.previewPath || p.path),
        light: isLight(p),
        // La ligera siempre es JPG, aunque la original fuera PNG u otro formato
        download: await signedDownload(p.path, isLight(p) ? `${p.name.replace(/\.[^.]+$/, "")}.jpg` : p.name),
      }))
    ),
  };
}

async function ownedPost(client: Client, id?: string | null) {
  if (!id) throw new PortalError("Falta la publicación");
  const { data } = await db.models.ContentPost.get({ id });
  if (!data || data.clientId !== client.id) throw new PortalError("Publicación no encontrada");
  return data;
}

async function doAction(sub: string, name: string, args: Args) {
  const action = args.action ?? "";

  // Ligar la cuenta con el código que dio la agencia
  if (action === "link") {
    const code = (args.text ?? "").trim().toUpperCase();
    if (code.length < 6) throw new PortalError("Código inválido");
    const already = await clientOf(sub);
    if (already) return { ok: true };
    const matches = await listAll((nextToken) =>
      db.models.PortalAccess.list({ filter: { code: { eq: code } }, nextToken })
    );
    const access = matches.find((a) => a.enabled !== false);
    if (!access) throw new PortalError("Ese código no existe. Revísalo con tu contacto en Simetría.");
    const users = ((access.users ?? []).filter(Boolean) as string[]).concat(sub);
    await db.models.PortalAccess.update({ id: access.id, users });
    return { ok: true };
  }

  const client = await clientOf(sub);
  if (!client) throw new PortalError("Tu cuenta todavía no está ligada a un cliente");
  const now = new Date().toISOString();

  switch (action) {
    case "approvePost": {
      const post = await ownedPost(client, args.id);
      await db.models.ContentPost.update({
        id: post.id,
        status: "programado",
        clientApproval: "aprobado",
        clientComment: (args.text ?? "").trim() || null,
        clientApprovalAt: now,
      });
      return { ok: true };
    }
    case "requestChanges": {
      const post = await ownedPost(client, args.id);
      const comment = (args.text ?? "").trim();
      if (!comment) throw new PortalError("Cuéntanos qué cambio necesitas");
      await db.models.ContentPost.update({
        id: post.id,
        status: "diseno",
        clientApproval: "cambios",
        clientComment: comment,
        clientApprovalAt: now,
      });
      return { ok: true };
    }
    case "attachReceipt": {
      if (!args.id) throw new PortalError("Falta el pago");
      const path = (args.extra ?? "").trim();
      if (!path.startsWith("portal/")) throw new PortalError("Archivo inválido");
      const { data: payment } = await db.models.Payment.get({ id: args.id });
      if (!payment || payment.clientId !== client.id) throw new PortalError("Pago no encontrado");
      await db.models.Payment.update({
        id: payment.id,
        receiptPath: path,
        receiptNote: (args.text ?? "").trim() || null,
        receiptAt: now,
      });
      return { ok: true };
    }
    // Copia firmada del contrato. id = contrato, extra = ruta en S3, text = nombre del archivo
    case "attachSignedContract": {
      if (!args.id) throw new PortalError("Falta el contrato");
      const { data: contract } = await db.models.Contract.get({ id: args.id });
      if (!contract || contract.clientId !== client.id || !CONTRACT_VISIBLE.includes(contract.status)) {
        throw new PortalError("Contrato no encontrado");
      }
      if (contract.status === "firmado") throw new PortalError("Este contrato ya está firmado");
      const path = (args.extra ?? "").trim();
      // La ruta lleva el id del contrato para que nadie pueda ligar el archivo de otro cliente
      const parts = path.split("/");
      if (parts.length !== 5 || parts[0] !== "portal" || parts[2] !== "contratos" || parts[3] !== contract.id) {
        throw new PortalError("Archivo inválido");
      }
      await db.models.Contract.update({
        id: contract.id,
        status: "firma_recibida",
        signedPath: path,
        signedName: (args.text ?? "").trim().slice(0, 200) || "contrato-firmado.pdf",
        signedAt: now,
      });
      return { ok: true };
    }
    case "createTicket": {
      const title = (args.text ?? "").trim();
      if (!title) throw new PortalError("Escribe un título");
      await db.models.Ticket.create({
        clientId: client.id,
        title: title.slice(0, 200),
        description: (args.extra ?? "").trim().slice(0, 5000) || null,
        kind: "cambio",
        priority: "normal",
        status: "abierto",
        fromPortal: true,
        comments: [],
      });
      return { ok: true };
    }
    case "commentTicket": {
      if (!args.id) throw new PortalError("Falta el ticket");
      const text = (args.text ?? "").trim();
      if (!text) throw new PortalError("Escribe un mensaje");
      const { data: ticket } = await db.models.Ticket.get({ id: args.id });
      if (!ticket || ticket.clientId !== client.id) throw new PortalError("Ticket no encontrado");
      const comments = [
        ...(ticket.comments ?? []).filter(Boolean),
        { author: client.contactName || client.name, fromClient: true, text: text.slice(0, 5000), at: now },
      ];
      await db.models.Ticket.update({
        id: ticket.id,
        comments,
        status: ticket.status === "resuelto" || ticket.status === "esperando_cliente" ? "abierto" : ticket.status,
      });
      return { ok: true };
    }
    // Marcar / desmarcar una foto como elegida. id = galería, extra = ruta de la foto, text = "1" o "0"
    case "selectPhoto": {
      const g = await ownedGallery(client, args.id);
      if (g.status === "aprobada") throw new PortalError("Esta galería ya está aprobada");
      const photos = (g.photos ?? []).filter(Boolean) as Photo[];
      const target = photos.find((p) => p.path === args.extra);
      if (!target) throw new PortalError("Foto no encontrada");
      const select = args.text === "1";
      if (select && g.maxSelections && photos.filter((p) => p.selected).length >= g.maxSelections) {
        throw new PortalError(`Puedes elegir hasta ${g.maxSelections} fotos`);
      }
      target.selected = select;
      await db.models.PhotoGallery.update({ id: g.id, photos });
      return { ok: true };
    }
    case "approveGallery": {
      const g = await ownedGallery(client, args.id);
      await db.models.PhotoGallery.update({
        id: g.id,
        status: "aprobada",
        clientComment: (args.text ?? "").trim().slice(0, 5000) || null,
        clientDecisionAt: now,
      });
      return { ok: true };
    }
    case "galleryChanges": {
      const g = await ownedGallery(client, args.id);
      const comment = (args.text ?? "").trim();
      if (!comment) throw new PortalError("Cuéntanos qué necesitas");
      await db.models.PhotoGallery.update({
        id: g.id,
        status: "cambios",
        clientComment: comment.slice(0, 5000),
        clientDecisionAt: now,
      });
      return { ok: true };
    }
    default:
      throw new PortalError(`Acción desconocida: ${name}/${action}`);
  }
}

export const handler = async (event: AppSyncResolverEvent<Args>) => {
  const identity = event.identity as AppSyncIdentityCognito | null;
  const sub = identity?.sub;
  if (!sub) throw new Error("No autorizado");

  try {
    if (event.info.fieldName === "portalData") {
      const client = await clientOf(sub);
      if (!client) return { linked: false };
      return await getData(client);
    }
    if (event.info.fieldName === "portalGallery") {
      const client = await clientOf(sub);
      if (!client) throw new PortalError("Tu cuenta todavía no está ligada a un cliente");
      return await getGallery(client, event.arguments?.id ?? "");
    }
    return await doAction(sub, event.info.fieldName, event.arguments ?? {});
  } catch (err) {
    if (err instanceof PortalError) return { ok: false, error: err.message };
    console.error(err);
    throw err;
  }
};
