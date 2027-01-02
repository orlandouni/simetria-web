import { defineFunction } from "@aws-amplify/backend";

/** Atiende el portal de clientes: lee y cambia solo los datos del cliente que entra. */
export const portal = defineFunction({
  name: "portal",
  entry: "./handler.ts",
  timeoutSeconds: 25,
  memoryMB: 1024, // arma el PDF de los contratos firmados
  // Va en el stack de datos porque es un resolver de la API (evita dependencias circulares)
  resourceGroupName: "data",
  environment: {
    SENDER: "Simetria <contacto@simetria-agencia.com>",
    REPLY_TO: "orlandito.bjz@gmail.com",
    SITE_URL: "https://simetria-agencia.com",
  },
});
