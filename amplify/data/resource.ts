import { type ClientSchema, a, defineData } from "@aws-amplify/backend";
import { sendEmail } from "../functions/send-email/resource";

/**
 * Modelos de datos de Simetría.
 *
 * Seguridad por grupos de Cognito:
 *  - admin: todo.
 *  - community (community manager): calendario, reportes y ver clientes.
 *  - disenador, creador (creador de contenido), fotografo: calendario y ver clientes.
 * El dinero (cobros, cotizaciones, mensualidades) y los leads son solo de admin.
 * El público (api key) solo puede leer el portafolio y enviar mensajes de contacto.
 */
// Grupos del equipo (además de "admin")
const TEAM = ["community", "disenador", "creador", "fotografo"];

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
      monthlyFee: a.float().authorization((allow) => [allow.group("admin")]),
      billingDay: a.integer().authorization((allow) => [allow.group("admin")]), // día del mes en que se cobra
      contractEndDate: a.date().authorization((allow) => [allow.group("admin")]), // fecha de renovación
      postsPerMonth: a.integer(),
      startDate: a.date(),
      status: a.string(), // activo | pausado | terminado
      notes: a.string(),
      posts: a.hasMany("ContentPost", "clientId"),
      reports: a.hasMany("MonthlyReport", "clientId"),
      payments: a.hasMany("Payment", "clientId"),
    })
    .authorization((allow) => [
      allow.group("admin"),
      allow.groups(TEAM).to(["read"]),
    ]),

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
    .authorization((allow) => [allow.groups(["admin", ...TEAM])]),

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
    .authorization((allow) => [allow.groups(["admin", "community"])]),

  // ---------- Equipo ----------
  // Perfil de cada persona del equipo. Lo crea la propia persona la primera
  // vez que entra al panel, así queda ligado a su usuario (campo owner) y se le
  // pueden asignar tareas. El acceso real lo da su grupo de Cognito.
  TeamMember: a
    .model({
      name: a.string().required(),
      email: a.string().required(),
      role: a.string().required(), // admin | community | disenador | creador | fotografo
      phone: a.string(),
      active: a.boolean(),
      owner: a.string(), // lo llena Amplify con el usuario que creó el perfil
    })
    .authorization((allow) => [
      allow.owner().to(["create", "read", "update"]),
      allow.group("admin"),
      allow.groups(TEAM).to(["read"]),
    ]),

  // Tareas asignadas a una persona. Solo esa persona (y admin) puede cambiarlas:
  // la persona la avanza hasta "revision" y admin la aprueba o la regresa.
  // Cada quien también puede crearse tareas "extra" para sí mismo.
  Task: a
    .model({
      title: a.string().required(),
      description: a.string(),
      clientId: a.id(),
      postId: a.id(), // publicación del calendario relacionada (opcional)
      assigneeId: a.id().required(), // TeamMember
      assigneeOwner: a.string().required(), // owner del TeamMember (para permisos)
      dueDate: a.date(),
      priority: a.string(), // baja | normal | alta
      status: a.string().required(), // pendiente | en_progreso | revision | completada
      feedback: a.string(), // comentario de admin al regresarla
      deliveryNote: a.string(), // nota de la persona al entregarla
      completedAt: a.datetime(),
      extra: a.boolean(), // la creó la propia persona (trabajo extra)
    })
    .authorization((allow) => [
      allow.group("admin"),
      // La persona puede crearse tareas extra, pero solo asignadas a sí misma
      allow.ownerDefinedIn("assigneeOwner").to(["create", "read", "update"]),
      allow.groups(TEAM).to(["read"]),
    ]),

  // ---------- Dinero (solo admin) ----------
  Payment: a
    .model({
      clientId: a.id().required(),
      client: a.belongsTo("Client", "clientId"),
      concept: a.string().required(), // "Mensualidad diciembre 2026"
      period: a.string(), // "2026-12" si es mensualidad
      amount: a.float().required(),
      dueDate: a.date().required(),
      status: a.string().required(), // pendiente | pagado | cancelado (vencido se calcula)
      paidDate: a.date(),
      method: a.string(), // transferencia | efectivo | tarjeta | deposito | otro
      reference: a.string(),
      notes: a.string(),
      lastReminderAt: a.datetime(),
    })
    .authorization((allow) => [allow.group("admin")]),

  ServicePackage: a
    .model({
      name: a.string().required(),
      category: a.string().required(), // redes | fotoshoot | web | otro
      description: a.string(),
      includes: a.string().array(), // lista de lo que incluye
      price: a.float().required(),
      billing: a.string().required(), // mensual | unico
      active: a.boolean(),
      order: a.integer(),
    })
    .authorization((allow) => [allow.group("admin")]),

  QuoteItem: a.customType({
    description: a.string().required(),
    detail: a.string(),
    quantity: a.float().required(),
    unitPrice: a.float().required(),
    billing: a.string(), // mensual | unico
  }),

  Quote: a
    .model({
      number: a.string().required(), // COT-2026-001
      date: a.date().required(),
      validUntil: a.date(),
      clientId: a.id(), // si ya es cliente
      leadId: a.id(), // si viene de un lead
      recipientName: a.string().required(),
      recipientCompany: a.string(),
      recipientEmail: a.string(),
      items: a.ref("QuoteItem").array(),
      discount: a.float(), // monto en MXN
      includeTax: a.boolean(), // sumar IVA 16%
      notes: a.string(),
      status: a.string().required(), // borrador | enviada | aceptada | rechazada
    })
    .authorization((allow) => [allow.group("admin")]),

  // Envía un correo (recordatorios de pago, cotizaciones) con SES.
  sendEmail: a
    .mutation()
    .arguments({
      to: a.string().required(),
      subject: a.string().required(),
      body: a.string().required(),
    })
    .returns(a.boolean())
    .authorization((allow) => [allow.group("admin")])
    .handler(a.handler.function(sendEmail)),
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
