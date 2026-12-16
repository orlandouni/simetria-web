import { defineStorage } from "@aws-amplify/backend";

export const storage = defineStorage({
  name: "simetriaMedia",
  access: (allow) => ({
    // Fotos públicas del portafolio del sitio
    "portafolio/*": [
      allow.guest.to(["read"]),
      allow.groups(["admin"]).to(["read", "write", "delete"]),
    ],
    // Artes del calendario de contenido (privado, solo el equipo)
    "contenido/*": [
      allow.groups(["admin", "community", "disenador", "creador", "fotografo"]).to(["read", "write", "delete"]),
    ],
    // Comprobantes de pago que suben los clientes desde su portal
    "portal/{entity_id}/*": [
      allow.entity("identity").to(["read", "write"]),
      allow.groups(["admin"]).to(["read", "delete"]),
    ],
  }),
});
