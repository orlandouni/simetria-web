import { defineStorage } from "@aws-amplify/backend";

// Grupos con acceso total
const ADMINS = ["admin", "desarrollador", "disenador"];

export const storage = defineStorage({
  name: "simetriaMedia",
  access: (allow) => ({
    // Fotos públicas del portafolio del sitio
    "portafolio/*": [
      allow.guest.to(["read"]),
      allow.groups([...ADMINS, "fotografo"]).to(["read", "write", "delete"]),
    ],
    // Artes del calendario de contenido (privado, solo el equipo)
    "contenido/*": [
      allow.groups([...ADMINS, "community", "creador", "fotografo"]).to(["read", "write", "delete"]),
    ],
    // Fotos de los fotoshoots que se entregan al cliente. El cliente no lee
    // directo: el portal le da links temporales solo de sus galerías.
    "galerias/*": [
      allow.groups([...ADMINS, "fotografo"]).to(["read", "write", "delete"]),
      allow.groups(["community", "creador"]).to(["read"]),
    ],
    // Reportes en PDF por cliente (reportes/{clientId}/...). El cliente no lee
    // directo: el portal le da links temporales solo de los suyos.
    "reportes/*": [
      allow.groups([...ADMINS, "community"]).to(["read", "write", "delete"]),
      allow.groups(["creador", "fotografo"]).to(["read"]),
    ],
    // Contratos que sube el equipo. El cliente no lee directo: el portal le da
    // links temporales solo de los suyos.
    "contratos/*": [allow.groups(ADMINS).to(["read", "write", "delete"])],
    // Comprobantes de pago y contratos firmados que suben los clientes desde su portal
    "portal/{entity_id}/*": [
      allow.entity("identity").to(["read", "write"]),
      allow.groups(ADMINS).to(["read", "delete"]),
    ],
  }),
});
