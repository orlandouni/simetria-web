import { SendRawEmailCommand, SESClient } from "@aws-sdk/client-ses";

const ses = new SESClient({});

export type ContractEmail = {
  to: string;
  subject: string;
  label: string;
  color: string;
  title: string;
  intro: string;
  rows: [label: string, value: string][];
  button: string;
  /** Ruta dentro del sitio, ej. /portal?contrato=... */
  path: string;
  attachment?: { name: string; bytes: Uint8Array };
};

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Mismo diseño que los correos de tareas: tablas y estilos dentro de cada etiqueta
function toHtml(mail: ContractEmail, link: string) {
  const font = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;";
  const rows = mail.rows
    .map(
      ([label, value]) => `<tr>
<td width="84" valign="top" style="${font}padding:7px 12px 7px 0;font-size:13px;line-height:20px;color:#6b6b64;">${escapeHtml(label)}</td>
<td valign="top" style="${font}padding:7px 0;font-size:15px;line-height:20px;color:#161616;">${escapeHtml(value)}</td>
</tr>`
    )
    .join("");
  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(mail.subject)}</title></head>
<body style="margin:0;padding:0;background:#efeee9;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#efeee9;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td style="padding:0 0 20px;"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="${process.env.SITE_URL}/correo/logo.png" width="56" height="56" alt="" style="display:block;border:0;border-radius:28px;"></td>
<td style="${font}padding-left:14px;font-size:18px;line-height:24px;font-weight:bold;color:#161616;">Simetría</td>
</tr></table></td></tr>
<tr><td style="background:#ffffff;border-radius:12px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="${font}padding:32px 32px 0;font-size:14px;line-height:20px;font-weight:bold;color:${mail.color};">${escapeHtml(mail.label)}</td></tr>
<tr><td style="${font}padding:6px 32px 0;font-size:24px;line-height:31px;font-weight:bold;color:#161616;">${escapeHtml(mail.title)}</td></tr>
<tr><td style="${font}padding:12px 32px 0;font-size:16px;line-height:24px;color:#45453f;">${escapeHtml(mail.intro)}</td></tr>
<tr><td style="padding:16px 32px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table></td></tr>
<tr><td style="padding:24px 32px 32px;"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#4f68d1" style="border-radius:24px;">
<a href="${escapeHtml(link)}" style="${font}display:inline-block;padding:14px 28px;font-size:16px;line-height:20px;font-weight:bold;color:#ffffff;text-decoration:none;">${escapeHtml(mail.button)}</a>
</td></tr></table></td></tr>
</table></td></tr>
<tr><td style="${font}padding:20px 4px 0;font-size:13px;line-height:19px;color:#6b6b64;">Si tienes dudas, responde este correo.</td></tr>
</table></td></tr></table>
</body></html>`;
}

const b64 = (data: string | Uint8Array) =>
  Buffer.from(data as Uint8Array)
    .toString("base64")
    .replace(/.{76}/g, "$&\r\n");

/** Encabezado con acentos, en pedazos porque cada uno admite 75 caracteres. */
function header(text: string): string {
  const parts: string[] = [];
  let part = "";
  for (const ch of text.replace(/[\r\n]+/g, " ")) {
    if (Buffer.byteLength(part + ch) > 42) {
      parts.push(part);
      part = "";
    }
    part += ch;
  }
  parts.push(part);
  return parts.map((p) => `=?UTF-8?B?${Buffer.from(p).toString("base64")}?=`).join("\r\n ");
}

/** Arma el correo completo (texto, HTML y el PDF adjunto si lleva). */
export function buildContractEmail(mail: ContractEmail): string {
  const link = `${process.env.SITE_URL}${mail.path}`;
  const text = [
    mail.title,
    "",
    mail.intro,
    "",
    ...mail.rows.map(([label, value]) => `${label}: ${value}`),
    "",
    `${mail.button}: ${link}`,
    "",
    "Simetría",
  ].join("\n");
  const part = (type: string, body: string) =>
    `Content-Type: ${type}; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(body)}\r\n`;
  const file = mail.attachment;
  return [
    `From: ${process.env.SENDER}`,
    `To: ${mail.to}`,
    ...(process.env.REPLY_TO ? [`Reply-To: ${process.env.REPLY_TO}`] : []),
    `Subject: ${header(mail.subject)}`,
    "MIME-Version: 1.0",
    'Content-Type: multipart/mixed; boundary="mixto"',
    "",
    "--mixto",
    'Content-Type: multipart/alternative; boundary="alterna"',
    "",
    "--alterna",
    part("text/plain", text) + "--alterna",
    part("text/html", toHtml(mail, link)) + "--alterna--",
    ...(file
      ? [
          "--mixto",
          "Content-Type: application/pdf",
          "Content-Transfer-Encoding: base64",
          `Content-Disposition: attachment; filename="${file.name.replace(/[^\w.-]/g, "_")}"`,
          "",
          b64(file.bytes),
        ]
      : []),
    "--mixto--",
    "",
  ].join("\r\n");
}

export async function sendContractEmail(mail: ContractEmail) {
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(mail.to)) throw new Error("Correo inválido");
  await ses.send(
    new SendRawEmailCommand({
      Destinations: [mail.to],
      RawMessage: { Data: Buffer.from(buildContractEmail(mail)) },
    })
  );
}
