import { type ClientSchema, a, defineData } from "@aws-amplify/backend";

/**
 * Modelos de datos de Simetría.
 *
 * Seguridad: todo lo administrativo solo lo puede leer o cambiar el grupo
 * "admin" de Cognito. El público (api key) solo puede leer el portafolio y
 * enviar mensajes de contacto.
 */
const schema = a.schema({
  // ---------- Sitio público ----------
  PortfolioItem: a
    .model({
      name: a.string().required(),
      category: a.string().required(),
      imageUrls: a.string().array(),
    })
    .authorization((allow) => [
      allow.publicApiKey().to(["read"]),
      allow.group("admin"),
    ]),

  // Cada mensaje del formulario de contacto es un lead del embudo de ventas.
  ContactSubmission: a
    .model({
      name: a.string().required(),
      email: a.string().required(),
      message: a.string().required(),
      // Campos del CRM (los llena el equipo desde el admin)
      phone: a.string(),
      company: a.string(),
      service: a.string(), // redes, fotoshoot, web, otro
      source: a.string(), // web | instagram | whatsapp | referido | otro (vacío = web)
      status: a.string(), // nuevo | contactado | propuesta | ganado | perdido (vacío = nuevo)
      estimatedValue: a.float(),
      followUpDate: a.date(),
      notes: a.string(),
      clientId: a.id(), // cliente creado al ganar el lead
    })
    .authorization((allow) => [
      allow.publicApiKey().to(["create"]),
      allow.group("admin"),
    ]),

  // ---------- Operación de la agencia ----------
  Client: a
    .model({
      name: a.string().required(), // nombre de la marca o negocio
      contactName: a.string(),
      email: a.string(),
      phone: a.string(),
      industry: a.string(),
      instagram: a.string(),
      tiktok: a.string(),
      facebook: a.string(),
      website: a.string(),
      services: a.string().array(), // redes, fotoshoot, web
      plan: a.string(), // ej. "Plan Crecimiento: 12 posts + 8 historias"
      monthlyFee: a.float(),
      postsPerMonth: a.integer(),
      startDate: a.date(),
      status: a.string(), // activo | pausado | terminado
      notes: a.string(),
      posts: a.hasMany("ContentPost", "clientId"),
      reports: a.hasMany("MonthlyReport", "clientId"),
    })
    .authorization((allow) => [allow.group("admin")]),

  ContentPost: a
    .model({
      clientId: a.id().required(),
      client: a.belongsTo("Client", "clientId"),
      date: a.date().required(),
      time: a.string(), // "18:30"
      network: a.string().required(), // instagram | tiktok | facebook | otro
      format: a.string(), // post | carrusel | reel | historia
      title: a.string().required(),
      copy: a.string(),
      hashtags: a.string(),
      status: a.string().required(), // idea | diseno | aprobacion | programado | publicado
      assetPaths: a.string().array(), // rutas en S3 bajo contenido/
      notes: a.string(),
    })
    .authorization((allow) => [allow.group("admin")]),

  NetworkMetrics: a.customType({
    network: a.string().required(),
    followersStart: a.integer(),
    followersEnd: a.integer(),
    reach: a.integer(),
    impressions: a.integer(),
    interactions: a.integer(),
    profileVisits: a.integer(),
  }),

  MonthlyReport: a
    .model({
      clientId: a.id().required(),
      client: a.belongsTo("Client", "clientId"),
      month: a.string().required(), // "2026-12"
      metrics: a.ref("NetworkMetrics").array(),
      highlights: a.string(), // lo mejor del mes
      recommendations: a.string(), // siguientes pasos
    })
    .authorization((allow) => [allow.group("admin")]),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: "apiKey",
    // 365 días (el máximo). Si la llave vence, el sitio deja de cargar el portafolio
    // y los deploys fallan. Renovarla cambiando este número antes de un año.
    apiKeyAuthorizationMode: { expiresInDays: 365 },
  },
});
