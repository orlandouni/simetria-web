import { defineFunction } from "@aws-amplify/backend";

/** Manda un correo a la persona del equipo cuando le asignan una tarea. */
export const notifyTask = defineFunction({
  name: "notify-task",
  entry: "./handler.ts",
  timeoutSeconds: 30,
  // Lee la base de datos con permisos propios: va en el stack de datos (evita dependencias circulares)
  resourceGroupName: "data",
  environment: {
    SENDER: "Simetria <avisos@simetria-agencia.com>",
    // A dónde llegan las respuestas al aviso
    REPLY_TO: "orlandito.bjz@gmail.com",
    SITE_URL: "https://simetria-agencia.com",
  },
});
