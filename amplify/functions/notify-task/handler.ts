import type { AttributeValue, DynamoDBStreamHandler } from "aws-lambda";
import { Amplify } from "aws-amplify";
import { generateClient } from "aws-amplify/data";
import { getAmplifyDataClientConfig } from "@aws-amplify/backend/function/runtime";
import { env } from "$amplify/env/notify-task";
import type { Schema } from "../../data/resource";
import { COLORS, firstName, sendTaskEmail, type TaskInfo } from "../shared/taskEmail";

const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env);
Amplify.configure(resourceConfig, libraryOptions);
const db = generateClient<Schema>();

type Image = Record<string, AttributeValue>;
type Member = { id: string; name: string; email: string };

async function getMember(id?: string): Promise<Member | null> {
  if (!id) return null;
  const { data } = await db.models.TeamMember.get({ id });
  return data?.email && data.active !== false ? data : null;
}

async function getAdmins(): Promise<Member[]> {
  const { data } = await db.models.TeamMember.list({ filter: { or: [{ role: { eq: "admin" } }, { role: { eq: "desarrollador" } }] }, limit: 1000 });
  return data.filter((m) => m.email && m.active !== false);
}

async function getClientName(id?: string) {
  if (!id) return null;
  const { data } = await db.models.Client.get({ id }, { selectionSet: ["name"] });
  return data?.name;
}

const taskInfo = (img: Image): TaskInfo => ({
  id: img.id?.S,
  title: img.title?.S,
  type: img.type?.S,
  dueDate: img.dueDate?.S,
  startTime: img.startTime?.S,
  endTime: img.endTime?.S,
  location: img.location?.S,
  priority: img.priority?.S,
  description: img.description?.S,
});

/** Avisa a la persona que tiene una tarea nueva (también si se la puso ella misma). */
async function notifyAssigned(img: Image) {
  const member = await getMember(img.assigneeId?.S);
  if (!member) return;
  const own = img.extra?.BOOL || img.createdById?.S === member.id;
  const title = img.title?.S ?? "Tarea";
  await sendTaskEmail({
    to: member.email,
    subject: `Nueva tarea: ${title}`,
    label: "Nueva tarea",
    color: COLORS.azul,
    intro: `Hola ${firstName(member.name)}, ${own ? "agregaste esta tarea a tu lista." : "te asignaron una tarea nueva."}`,
    task: taskInfo(img),
    clientName: await getClientName(img.clientId?.S),
    note: { title: "Detalles", text: img.description?.S },
    button: "Ver tarea",
  });
}

/** Confirma a quien dejó la tarea que la persona ya la terminó. */
async function notifyFinished(img: Image) {
  const assigneeId = img.assigneeId?.S;
  // Si se la puso a sí misma no hay a quién confirmarle
  if (img.extra?.BOOL || img.createdById?.S === assigneeId) return;

  // Las tareas viejas no guardan quién las dejó: en ese caso se avisa a los admin
  const creator = await getMember(img.createdById?.S);
  const recipients = (creator ? [creator] : await getAdmins()).filter((m) => m.id !== assigneeId);
  if (recipients.length === 0) return;

  const assignee = assigneeId ? (await db.models.TeamMember.get({ id: assigneeId })).data : null;
  const title = img.title?.S ?? "Tarea";
  const clientName = await getClientName(img.clientId?.S);
  const needsReview = img.status?.S === "revision";
  const files = img.deliveryPaths?.L?.length;
  const extra: [string, string][] = [];
  if (img.deliveryLink?.S) extra.push(["Link", img.deliveryLink.S]);
  if (files) extra.push(["Archivos", `${files} ${files === 1 ? "archivo subido" : "archivos subidos"}`]);

  for (const to of recipients) {
    try {
      await sendTaskEmail({
        to: to.email,
        subject: `Tarea terminada: ${title}`,
        label: "Tarea terminada",
        color: COLORS.verde,
        intro: `Hola ${firstName(to.name)}, ${assignee?.name ?? "la persona asignada"} terminó esta tarea.${
          needsReview ? " Revísala para aprobarla o regresarla." : ""
        }`,
        task: taskInfo(img),
        clientName,
        extra,
        note: { title: "Nota de entrega", text: img.deliveryNote?.S },
        button: needsReview ? "Revisar tarea" : "Ver tarea",
      });
    } catch (err) {
      console.error("No se pudo confirmar la tarea terminada", err);
    }
  }
}

/**
 * Escucha los cambios de la tabla de tareas:
 *  - al crearse o cambiar de persona, avisa a la persona asignada;
 *  - al entregarse (o completarse sin pasar por revisión), confirma a quien la dejó.
 */
export const handler: DynamoDBStreamHandler = async (event) => {
  for (const record of event.Records) {
    try {
      const img = record.dynamodb?.NewImage;
      if (!img || (record.eventName !== "INSERT" && record.eventName !== "MODIFY")) continue;
      const old = record.eventName === "MODIFY" ? record.dynamodb?.OldImage : undefined;

      if (old?.assigneeId?.S !== img.assigneeId?.S) await notifyAssigned(img);

      const isDone = (status?: string) => status === "revision" || status === "completada";
      if (old && isDone(img.status?.S) && !isDone(old.status?.S)) await notifyFinished(img);
    } catch (err) {
      // Un aviso fallido no debe detener los demás ni reintentar en bucle
      console.error("No se pudo avisar de la tarea", err);
    }
  }
};
