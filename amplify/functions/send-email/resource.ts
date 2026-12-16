import { defineFunction } from "@aws-amplify/backend";

export const sendEmail = defineFunction({
  name: "send-email",
  entry: "./handler.ts",
  // Va en el stack de datos porque es un resolver de la API. Si queda en el
  // stack de funciones se forma una dependencia circular con notify-contact.
  resourceGroupName: "data",
  environment: {
    // Remitente verificado en SES. Para que los correos lleguen bien a tus
    // clientes, verifica tu dominio en SES y cambia esto a algo como
    // "Simetría <contacto@simetria-agencia.com>".
    SENDER: "orlandito.bjz@gmail.com",
    // A dónde llegan las respuestas de los clientes.
    REPLY_TO: "orlandito.bjz@gmail.com",
  },
});
