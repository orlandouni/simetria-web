import { defineFunction } from "@aws-amplify/backend";

/** Atiende el portal de clientes: lee y cambia solo los datos del cliente que entra. */
export const portal = defineFunction({
  name: "portal",
  entry: "./handler.ts",
  timeoutSeconds: 20,
  // Va en el stack de datos porque es un resolver de la API (evita dependencias circulares)
  resourceGroupName: "data",
});
