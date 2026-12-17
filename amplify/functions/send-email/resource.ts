import { defineFunction } from "@aws-amplify/backend";

export const sendEmail = defineFunction({
  name: "send-email",
  entry: "./handler.ts",
  // Va en el stack de datos porque es un resolver de la API. Si queda en el
  // stack de funciones se forma una dependencia circular con notify-contact.
  resourceGroupName: "data",
  environment: {
    // Remitente con el dominio verificado en SES (DKIM en Route 53).
    // Sin acento en el nombre: SES no acepta caracteres especiales aquí sin codificar.
    SENDER: "Simetria <contacto@simetria-agencia.com>",
    // A dónde llegan las respuestas de los clientes.
    REPLY_TO: "orlandito.bjz@gmail.com",
  },
});
