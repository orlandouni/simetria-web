import type { ScheduledHandler } from "aws-lambda";
import { Amplify } from "aws-amplify";
import { generateClient } from "aws-amplify/data";
import { getAmplifyDataClientConfig } from "@aws-amplify/backend/function/runtime";
import { env } from "$amplify/env/task-reminder";
import type { Schema } from "../../data/resource";
import { COLORS, firstName, sendTaskEmail } from "../shared/taskEmail";

const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env);
Amplify.configure(resourceConfig, libraryOptions);
const db = generateClient<Schema>();

type Task = Schema["Task"]["type"];

const DAY = 24 * 60 * 60 * 1000;
// Sonora no cambia de horario: siempre es UTC-7
const SONORA_OFFSET = "-07:00";
// Las tareas sin hora cuentan como si fueran a las 9 de la mañana de su día
const DEFAULT_TIME = "09:00";

const sonoraDate = (ms: number) => new Date(ms - 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

async function listOpenTasks(from: string, to: string): Promise<Task[]> {
  const all: Task[] = [];
  let nextToken: string | null | undefined;
  do {
    const res = await db.models.Task.list({
      filter: {
        dueDate: { between: [from, to] },
        or: [{ status: { eq: "pendiente" } }, { status: { eq: "en_progreso" } }],
      },
      limit: 1000,
      nextToken,
    });
    if (res.errors) throw new Error(JSON.stringify(res.errors));
    all.push(...res.data);
    nextToken = res.nextToken;
  } while (nextToken);
  return all;
}

async function setReminder(id: string, reminderFor: string | null) {
  const { errors } = await db.models.Task.update({ id, reminderFor });
  if (errors) throw new Error(JSON.stringify(errors));
}

async function remind(task: Task, now: number) {
  const time = task.startTime || DEFAULT_TIME;
  const due = `${task.dueDate}T${time}`;
  const dueMs = Date.parse(`${due}:00${SONORA_OFFSET}`);
  if (!(now >= dueMs - DAY && now < dueMs)) return;
  // Ya se avisó para esta fecha (si la fecha cambia, se vuelve a avisar)
  if (task.reminderFor === due) return;
  // Se creó con menos de 24 horas: el correo de "Nueva tarea" ya sirvió de aviso
  if (Date.parse(task.createdAt) > dueMs - DAY) return;

  const { data: member } = await db.models.TeamMember.get({ id: task.assigneeId });
  if (!member?.email || member.active === false) return;
  const client = task.clientId
    ? (await db.models.Client.get({ id: task.clientId }, { selectionSet: ["name"] })).data
    : null;

  // Se marca antes de mandar para que una falla al guardar no repita el correo cada 15 minutos
  await setReminder(task.id, due);
  try {
    const when = `${task.dueDate === sonoraDate(now) ? "hoy" : "mañana"}${task.startTime ? ` a las ${task.startTime}` : ""}`;
    await sendTaskEmail({
      to: member.email,
      subject: `Recordatorio: ${task.title} es ${when}`,
      label: "Recordatorio",
      color: COLORS.ambar,
      intro: `Hola ${firstName(member.name)}, tienes esta tarea para ${when}.`,
      task,
      clientName: client?.name,
      note: { title: "Detalles", text: task.description },
      button: "Ver tarea",
    });
  } catch (err) {
    await setReminder(task.id, task.reminderFor ?? null); // se reintenta en la siguiente vuelta
    throw err;
  }
}

/** Recuerda las tareas abiertas 24 horas antes. Cada fecha se avisa una sola vez. */
export const handler: ScheduledHandler = async () => {
  const now = Date.now();
  const tasks = await listOpenTasks(sonoraDate(now), sonoraDate(now + DAY));
  for (const task of tasks) {
    try {
      await remind(task, now);
    } catch (err) {
      console.error(`No se pudo recordar la tarea ${task.id}`, err);
    }
  }
};
