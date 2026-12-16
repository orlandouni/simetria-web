import { defineFunction } from "@aws-amplify/backend";

export const sendEmail = defineFunction({
  name: "send-email",
  entry: "./handler.ts",
  environment: {
    // Remitente verificado en SES. Para que los correos lleguen bien a tus
    // clientes, verifica tu dominio en SES y cambia esto a algo como
    // "Simetría <contacto@simetria-agencia.com>".
    SENDER: "orlandito.bjz@gmail.com",
    // A dónde llegan las respuestas de los clientes.
    REPLY_TO: "orlandito.bjz@gmail.com",
  },
});
