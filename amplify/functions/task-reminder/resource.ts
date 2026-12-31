import { defineFunction } from "@aws-amplify/backend";

/** Revisa cada 15 minutos qué tareas vencen en 24 horas y le avisa a la persona. */
export const taskReminder = defineFunction({
  name: "task-reminder",
  entry: "./handler.ts",
  schedule: "every 15m",
  timeoutSeconds: 60,
  // Lee la base de datos con permisos propios: va en el stack de datos (evita dependencias circulares)
  resourceGroupName: "data",
  environment: {
    SENDER: "Simetria <avisos@simetria-agencia.com>",
    // A dónde llegan las respuestas al aviso
    REPLY_TO: "orlandito.bjz@gmail.com",
    SITE_URL: "https://simetria-agencia.com",
  },
});
