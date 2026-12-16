import { SESClient, SendEmailCommand } from "@aws-sdk/client-ses";
import type { Schema } from "../../data/resource";

const ses = new SESClient({});

export const handler: Schema["sendEmail"]["functionHandler"] = async (event) => {
  const { to, subject, body } = event.arguments;
  const recipients = to
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));
  if (recipients.length === 0) throw new Error("Correo de destino inválido");

  await ses.send(
    new SendEmailCommand({
      Source: process.env.SENDER,
      ReplyToAddresses: process.env.REPLY_TO ? [process.env.REPLY_TO] : undefined,
      Destination: { ToAddresses: recipients },
      Message: {
        Subject: { Data: subject, Charset: "UTF-8" },
        Body: { Text: { Data: body, Charset: "UTF-8" } },
      },
    })
  );
  return true;
};
