import { SESClient, SendEmailCommand } from "@aws-sdk/client-ses";

const ses = new SESClient({});

const TYPES: Record<string, string> = {
  publicacion: "Publicación",
  contenido: "Creación de contenido",
  fotoshoot: "Fotoshoot",
  diseno: "Diseño",
  web: "Actualización de página",
  reunion: "Reunión",
  otro: "Otro",
};

export type TaskInfo = {
  id?: string | null;
  title?: string | null;
  type?: string | null;
  dueDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  location?: string | null;
  priority?: string | null;
  description?: string | null;
};

export type TaskEmail = {
  to: string;
  subject: string;
  /** Etiqueta arriba del título: "Nueva tarea", "Recordatorio"... */
  label: string;
  /** Color de la etiqueta y de la franja superior. */
  color: string;
  /** Primer renglón: "Hola Ana, te asignaron una tarea nueva." */
  intro: string;
  task: TaskInfo;
  clientName?: string | null;
  /** Bloque de texto con título (detalles de la tarea o nota de entrega). */
  note?: { title: string; text?: string | null };
  /** Datos extra debajo de los de la tarea. */
  extra?: [label: string, value: string][];
  button: string;
};

export const COLORS = { azul: "#4f68d1", ambar: "#b45309", verde: "#047857" };

export const firstName = (name: string) => name.split(" ")[0];

function fecha(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Texto seguro para el HTML: escapa, vuelve links las direcciones web y respeta los renglones. */
const richText = (s: string) =>
  s
    .split(/(https?:\/\/[^\s<>"]+)/)
    .map((part, i) =>
      i % 2
        ? `<a href="${escapeHtml(part)}" style="color:#4f68d1;word-break:break-all;">${escapeHtml(part)}</a>`
        : escapeHtml(part).replace(/\r?\n/g, "<br>")
    )
    .join("");

function rowsOf({ task, clientName, extra = [] }: TaskEmail): [string, string][] {
  const hora = task.startTime ? `, ${task.startTime}${task.endTime ? ` a ${task.endTime}` : ""}` : "";
  const rows: [string, string | null | undefined][] = [
    ["Fecha", task.dueDate ? `${fecha(task.dueDate)}${hora}` : null],
    ["Cliente", clientName],
    ["Tipo", task.type ? TYPES[task.type] ?? task.type : null],
    ["Lugar", task.location],
    ["Prioridad", task.priority === "alta" ? "Alta" : null],
    ...extra,
  ];
  return rows.filter((r): r is [string, string] => !!r[1]);
}

function toText(mail: TaskEmail, link: string) {
  return [
    mail.intro,
    "",
    mail.task.title ?? "Tarea",
    "",
    ...rowsOf(mail).map(([label, value]) => `${label}: ${value}`),
    ...(mail.note?.text ? ["", `${mail.note.title}:`, mail.note.text] : []),
    "",
    `${mail.button}: ${link}`,
    "",
    "— Simetría",
  ].join("\n");
}

// Los programas de correo solo entienden tablas y estilos dentro de cada etiqueta
function toHtml(mail: TaskEmail, link: string) {
  const site = process.env.SITE_URL ?? "";
  const font = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;";
  const rows = rowsOf(mail)
    .map(
      ([label, value]) => `
          <tr>
            <td width="84" valign="top" style="${font}padding:7px 12px 7px 0;font-size:13px;line-height:20px;color:#6b6b64;">${label}</td>
            <td valign="top" style="${font}padding:7px 0;font-size:15px;line-height:20px;color:#161616;">${richText(value)}</td>
          </tr>`
    )
    .join("");
  const note = mail.note?.text
    ? `
        <tr><td style="padding:16px 32px 0;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
            <td style="${font}background:#efeee9;border-radius:8px;padding:14px 16px;font-size:15px;line-height:22px;color:#161616;">
              <span style="font-size:13px;color:#6b6b64;">${escapeHtml(mail.note.title)}</span><br>${richText(mail.note.text)}
            </td>
          </tr></table>
        </td></tr>`
    : "";

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(mail.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#efeee9;">
<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(mail.intro)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#efeee9;">
  <tr><td align="center" style="padding:32px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
      <tr><td style="padding:0 0 20px;">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
          <td><img src="${site}/correo/logo.png" width="56" height="56" alt="" style="display:block;border:0;border-radius:28px;"></td>
          <td style="${font}padding-left:14px;font-size:18px;line-height:24px;font-weight:bold;color:#161616;">Simetría</td>
        </tr></table>
      </td></tr>
      <tr><td style="background:#ffffff;border-radius:12px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="${font}padding:32px 32px 0;font-size:14px;line-height:20px;font-weight:bold;color:${mail.color};">${escapeHtml(mail.label)}</td></tr>
        <tr><td style="${font}padding:6px 32px 0;font-size:24px;line-height:31px;font-weight:bold;color:#161616;">${escapeHtml(mail.task.title ?? "Tarea")}</td></tr>
        <tr><td style="${font}padding:12px 32px 0;font-size:16px;line-height:24px;color:#45453f;">${escapeHtml(mail.intro)}</td></tr>
        <tr><td style="padding:16px 32px 0;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}
          </table>
        </td></tr>${note}
        <tr><td style="padding:24px 32px 32px;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td bgcolor="#4f68d1" style="border-radius:24px;">
              <a href="${escapeHtml(link)}" style="${font}display:inline-block;padding:14px 28px;font-size:16px;line-height:20px;font-weight:bold;color:#ffffff;text-decoration:none;">${escapeHtml(mail.button)}</a>
            </td>
          </tr></table>
        </td></tr>
        </table>
      </td></tr>
      <tr><td style="${font}padding:20px 4px 0;font-size:13px;line-height:19px;color:#6b6b64;">
        Recibes este correo porque eres parte del equipo de Simetría.
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

/** Manda un correo del panel de tareas, con un botón que abre esa tarea. */
export async function sendTaskEmail(mail: TaskEmail) {
  const link = `${process.env.SITE_URL}/admin/tareas${mail.task.id ? `?tarea=${encodeURIComponent(mail.task.id)}` : ""}`;
  await ses.send(
    new SendEmailCommand({
      Source: process.env.SENDER,
      ReplyToAddresses: process.env.REPLY_TO ? [process.env.REPLY_TO] : undefined,
      Destination: { ToAddresses: [mail.to] },
      Message: {
        Subject: { Data: mail.subject, Charset: "UTF-8" },
        Body: {
          Html: { Data: toHtml(mail, link), Charset: "UTF-8" },
          Text: { Data: toText(mail, link), Charset: "UTF-8" },
        },
      },
    })
  );
}
