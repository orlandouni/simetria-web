import type { DynamoDBStreamHandler } from "aws-lambda";
import { SESClient, SendEmailCommand } from "@aws-sdk/client-ses";
import { Amplify } from "aws-amplify";
import { generateClient } from "aws-amplify/data";
import { getAmplifyDataClientConfig } from "@aws-amplify/backend/function/runtime";
import { env } from "$amplify/env/notify-task";
import type { Schema } from "../../data/resource";

const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env);
Amplify.configure(resourceConfig, libraryOptions);
const db = generateClient<Schema>();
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

function fecha(iso?: string) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

/**
 * Escucha los cambios de la tabla de tareas. Avisa cuando una tarea se crea
 * con alguien asignado o cuando se le cambia la persona. No avisa de las
 * tareas "extra" que cada quien se crea para sí mismo.
 */
export const handler: DynamoDBStreamHandler = async (event) => {
  for (const record of event.Records) {
    try {
      const img = record.dynamodb?.NewImage;
      if (!img || (record.eventName !== "INSERT" && record.eventName !== "MODIFY")) continue;
      const assigneeId = img.assigneeId?.S;
      if (!assigneeId) continue;
      if (record.eventName === "MODIFY" && record.dynamodb?.OldImage?.assigneeId?.S === assigneeId) continue;
      if (img.extra?.BOOL) continue;

      const { data: member } = await db.models.TeamMember.get({ id: assigneeId });
      if (!member?.email || member.active === false) continue;

      const clientId = img.clientId?.S;
      const client = clientId
        ? (await db.models.Client.get({ id: clientId }, { selectionSet: ["name"] })).data
        : null;

      const title = img.title?.S ?? "Tarea";
      const lines = [
        `Hola ${member.name.split(" ")[0]},`,
        "",
        `Te asignaron una tarea nueva: ${title}`,
        "",
        img.type?.S ? `Tipo: ${TYPES[img.type.S] ?? img.type.S}` : "",
        client?.name ? `Cliente: ${client.name}` : "",
        img.dueDate?.S
          ? `Fecha: ${fecha(img.dueDate.S)}${img.startTime?.S ? `, ${img.startTime.S}${img.endTime?.S ? `–${img.endTime.S}` : ""}` : ""}`
          : "",
        img.location?.S ? `Lugar: ${img.location.S}` : "",
        img.priority?.S === "alta" ? "Prioridad: ALTA" : "",
        img.description?.S ? `\n${img.description.S}` : "",
        "",
        `Ver tus tareas: ${process.env.SITE_URL}/admin/tareas`,
        "",
        "— Simetría",
      ].filter((l, i, all) => l !== "" || all[i - 1] !== "");

      await ses.send(
        new SendEmailCommand({
          Source: process.env.SENDER,
          ReplyToAddresses: process.env.REPLY_TO ? [process.env.REPLY_TO] : undefined,
          Destination: { ToAddresses: [member.email] },
          Message: {
            Subject: { Data: `Nueva tarea: ${title}`, Charset: "UTF-8" },
            Body: { Text: { Data: lines.join("\n"), Charset: "UTF-8" } },
          },
        })
      );
    } catch (err) {
      // Un aviso fallido no debe detener los demás ni reintentar en bucle
      console.error("No se pudo avisar de la tarea", err);
    }
  }
};
