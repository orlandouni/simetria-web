import { type ClientSchema, a, defineData } from "@aws-amplify/backend";
import { sendEmail } from "../functions/send-email/resource";
import { portal } from "../functions/portal/resource";
import { socialMetrics } from "../functions/social-metrics/resource";
import { notifyTask } from "../functions/notify-task/resource";
import { taskReminder } from "../functions/task-reminder/resource";

/**
 * Modelos de datos de Simetría.
 *
 * Seguridad por grupos de Cognito:
 *  - admin y desarrollador: todo.
 *  - disenador: todo, menos las tareas: ve las de todos, pero solo crea y avanza las suyas.
 *  - community (community manager): calendario, reportes y ver clientes.
 *  - creador (creador de contenido), fotografo: calendario, ver clientes y ver reportes.
 *  - fotografo además maneja los fotoshoots y el portafolio del sitio.
 * El dinero (cobros, cotizaciones, mensualidades) y los leads son solo de admin, desarrollador y disenador.
 * El público (api key) solo puede leer el portafolio y enviar mensajes de contacto.
 */
// Grupos con acceso total
const ADMINS = ["admin", "desarrollador", "disenador"];
// De los anteriores, los que mandan en las tareas de cualquier persona (asignar, editar, aprobar, borrar)
const ASSIGNERS = ["admin", "desarrollador"];
// Grupos del equipo (además de los de acceso total)
const TEAM = ["community", "creador", "fotografo"];

const schema = a
  .schema({
  // ---------- Sitio público ----------
  PortfolioItem: a
    .model({
      name: a.string().required(),
      category: a.string().required(),
      imageUrls: a.string().array(),
    })
    .authorization((allow) => [
      allow.publicApiKey().to(["read"]),
      allow.groups([...ADMINS, "fotografo"]),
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
      allow.groups(ADMINS),
    ]),

  // ---------- Operación de la agencia ----------
  Client: a
    .model({
      name: a.string().required(), // nombre de la marca o negocio
      contactName: a.string(),
      email: a.string(),
      phone: a.string(),
      // Datos legales para los contratos
      legalName: a.string().authorization((allow) => [allow.groups(ADMINS)]), // razón social o nombre completo
      taxId: a.string().authorization((allow) => [allow.groups(ADMINS)]), // RFC
      address: a.string().authorization((allow) => [allow.groups(ADMINS)]), // domicilio
      industry: a.string(),
      instagram: a.string(),
      tiktok: a.string(),
      facebook: a.string(),
      website: a.string(),
      services: a.string().array(), // redes, fotoshoot, web
      plan: a.string(), // ej. "Plan Crecimiento: 12 posts + 8 historias"
      monthlyFee: a.float().authorization((allow) => [allow.groups(ADMINS)]),
      billingDay: a.integer().authorization((allow) => [allow.groups(ADMINS)]), // día del mes en que se cobra
      contractEndDate: a.date().authorization((allow) => [allow.groups(ADMINS)]), // fecha de renovación
      postsPerMonth: a.integer(),
      startDate: a.date(),
      status: a.string(), // activo | pausado | terminado
      notes: a.string(),
      posts: a.hasMany("ContentPost", "clientId"),
      reports: a.hasMany("MonthlyReport", "clientId"),
      payments: a.hasMany("Payment", "clientId"),
    })
    .authorization((allow) => [
      allow.groups(ADMINS),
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
      clientApproval: a.string(), // aprobado | cambios (lo marca el cliente en su portal)
      clientComment: a.string(), // comentario del cliente al pedir cambios
      clientApprovalAt: a.datetime(),
    })
    .authorization((allow) => [allow.groups([...ADMINS, ...TEAM])]),

  NetworkMetrics: a.customType({
    network: a.string().required(),
    followersStart: a.integer(),
    followersEnd: a.integer(),
    reach: a.integer(),
    impressions: a.integer(),
    interactions: a.integer(),
    profileVisits: a.integer(),
    source: a.string(), // manual | auto (traído de la API de Meta/TikTok)
    syncedAt: a.datetime(),
  }),

  MonthlyReport: a
    .model({
      clientId: a.id().required(),
      client: a.belongsTo("Client", "clientId"),
      month: a.string().required(), // "2026-12"
      metrics: a.ref("NetworkMetrics").array(),
      highlights: a.string(), // lo mejor del mes
      recommendations: a.string(), // siguientes pasos
      visibleToClient: a.boolean(), // se muestra en el portal del cliente (vacío = no)
    })
    .authorization((allow) => [
      allow.groups([...ADMINS, "community"]),
      allow.groups(["creador", "fotografo"]).to(["read"]),
    ]),

  // Reportes en PDF que sube el equipo. El archivo vive en S3 bajo
  // reportes/{clientId}/ y el cliente lo abre con links temporales del portal.
  ReportFile: a
    .model({
      clientId: a.id().required(),
      month: a.string().required(), // "2026-12", mes que cubre el reporte
      title: a.string().required(),
      path: a.string().required(),
      fileName: a.string().required(),
      size: a.integer(),
      uploadedBy: a.string(), // nombre de quien lo subió
      visibleToClient: a.boolean(), // se muestra en el portal del cliente (vacío = sí)
    })
    .authorization((allow) => [
      allow.groups([...ADMINS, "community"]),
      allow.groups(["creador", "fotografo"]).to(["read"]),
    ]),

  ActivityItem: a.customType({
    kind: a.string().required(), // ver ACTIVITY_KINDS en src/lib/activities.ts
    date: a.date().required(),
    title: a.string().required(),
    detail: a.string(),
    person: a.string(), // quién lo hizo, solo si se eligió mostrárselo al cliente
  }),

  // Reporte de lo que todo el equipo hizo para un cliente en un periodo. Al crearlo
  // ya se ve en el portal. Junta tareas completadas de todos, por eso es solo de ASSIGNERS.
  ActivityReport: a
    .model({
      clientId: a.id().required(),
      from: a.date().required(),
      to: a.date().required(),
      message: a.string(),
      items: a.ref("ActivityItem").array(),
      createdBy: a.string(), // nombre de quien lo mandó
      emailedTo: a.string(), // correo al que se mandó (vacío = solo portal)
    })
    .authorization((allow) => [allow.groups(ASSIGNERS)]),

  // ---------- Equipo ----------
  // Perfil de cada persona del equipo. Lo crea la propia persona la primera
  // vez que entra al panel, así queda ligado a su usuario (campo owner) y se le
  // pueden asignar tareas. El acceso real lo da su grupo de Cognito.
  TeamMember: a
    .model({
      name: a.string().required(),
      email: a.string().required(),
      role: a.string().required(), // admin | desarrollador | community | disenador | creador | fotografo
      phone: a.string(),
      active: a.boolean(),
      owner: a.string(), // lo llena Amplify con el usuario que creó el perfil
    })
    .authorization((allow) => [
      allow.owner().to(["create", "read", "update"]),
      allow.groups(ADMINS),
      allow.groups(TEAM).to(["read"]),
    ]),

  // Tareas asignadas a una persona. Solo esa persona (y ASSIGNERS) puede
  // cambiarlas: la persona la avanza hasta "revision" y ASSIGNERS la aprueba o la regresa.
  // Cada quien también puede crearse tareas "extra" para sí mismo.
  // Solo ASSIGNERS decide de quién es una tarea: los campos assigneeId y
  // assigneeOwner tienen sus propias reglas para que nadie más pueda pasársela a otro.
  Task: a
    .model({
      title: a.string().required(),
      description: a.string(),
      clientId: a.id(),
      postId: a.id(), // publicación del calendario relacionada (opcional)
      assigneeId: a
        .id()
        .required() // TeamMember
        .authorization((allow) => [
          allow.groups(ASSIGNERS),
          allow.ownerDefinedIn("assigneeOwner").to(["create", "read"]),
          allow.groups([...TEAM, "disenador"]).to(["read"]),
        ]),
      assigneeOwner: a
        .string()
        .required() // owner del TeamMember (para permisos)
        .authorization((allow) => [
          allow.groups(ASSIGNERS),
          allow.ownerDefinedIn("assigneeOwner").to(["create", "read"]),
          allow.groups([...TEAM, "disenador"]).to(["read"]),
        ]),
      type: a.string(), // publicacion | fotoshoot | contenido | web | diseno | reunion | otro
      network: a.string(), // instagram | tiktok | facebook | otro (vacío = la de su publicación, o ninguna)
      dueDate: a.date(), // día de entrega o día de la actividad
      startTime: a.string(), // "10:00" (fotoshoots, reuniones)
      endTime: a.string(),
      location: a.string(), // dirección del fotoshoot, link de la reunión...
      priority: a.string(), // baja | normal | alta
      status: a.string().required(), // pendiente | en_progreso | revision | completada
      feedback: a.string(), // comentario de admin al regresarla
      deliveryNote: a.string(), // nota de la persona al entregarla
      deliveryLink: a.string(), // link a Drive / WeTransfer con lo entregado
      deliveryPaths: a.string().array(), // archivos subidos a S3 (contenido/entregas/...)
      completedAt: a.datetime(),
      extra: a.boolean(), // la creó la propia persona (trabajo extra)
      createdById: a.id(), // TeamMember que dejó la tarea (se le confirma al terminarla)
      reminderFor: a.string(), // fecha y hora de la que ya se mandó recordatorio
    })
    .authorization((allow) => [
      allow.groups(ASSIGNERS),
      // La persona puede crearse tareas extra, pero solo asignadas a sí misma.
      // "delete" aquí solo le deja vaciar campos (ej. entregar sin nota): borrar la
      // tarea exige "delete" en todos los campos y no lo tiene en assigneeId/assigneeOwner.
      allow.ownerDefinedIn("assigneeOwner").to(["create", "read", "update", "delete"]),
      allow.groups([...TEAM, "disenador"]).to(["read"]),
    ]),

  // ---------- Proyectos web y soporte ----------
  Project: a
    .model({
      clientId: a.id().required(),
      name: a.string().required(),
      kind: a.string(), // web | landing | tienda | app | otro
      status: a.string().required(), // planeacion | diseno | desarrollo | revision | publicado | pausado
      url: a.string(), // sitio publicado
      stagingUrl: a.string(), // versión de prueba para que el cliente revise
      description: a.string(),
      startDate: a.date(),
      dueDate: a.date(),
      progress: a.integer(), // 0 a 100
      budget: a.float().authorization((allow) => [allow.groups(ADMINS)]),
      visibleToClient: a.boolean(), // se muestra en el portal del cliente
    })
    .authorization((allow) => [allow.groups(ADMINS), allow.groups(TEAM).to(["read"])]),

  TicketComment: a.customType({
    author: a.string().required(),
    fromClient: a.boolean(),
    text: a.string().required(),
    at: a.datetime().required(),
  }),

  Ticket: a
    .model({
      // Al equipo se le da "delete" en el modelo solo para que pueda vaciar campos
      // (ej. resolvedAt al reabrir). Borrar el ticket exige "delete" en todos los
      // campos, y aquí no lo tiene.
      clientId: a
        .id()
        .required()
        .authorization((allow) => [allow.groups(ADMINS), allow.groups(TEAM).to(["read", "update"])]),
      projectId: a.id(),
      title: a.string().required(),
      description: a.string(),
      kind: a.string(), // cambio | falla | contenido | otro
      priority: a.string(), // baja | normal | alta
      status: a.string().required(), // abierto | en_progreso | esperando_cliente | resuelto
      fromPortal: a.boolean(), // lo abrió el cliente desde su portal
      assigneeId: a.id(), // TeamMember
      comments: a.ref("TicketComment").array(),
      resolvedAt: a.datetime(),
    })
    .authorization((allow) => [allow.groups(ADMINS), allow.groups(TEAM).to(["read", "update", "delete"])]),

  // ---------- Entrega de fotoshoots ----------
  // Cada foto vive en S3 bajo galerias/{clientId}/{galleryId}/. En las fotos nuevas
  // "path" es la versión ligera (previews/) y la original va en Drive (downloadLink).
  // En las viejas "path" es el original (originales/) y "previewPath" la ligera.
  GalleryPhoto: a.customType({
    path: a.string().required(),
    previewPath: a.string(),
    name: a.string().required(),
    size: a.integer(),
    selected: a.boolean(), // el cliente la aprobó / eligió
    comment: a.string(), // comentario del cliente sobre esta foto
  }),

  PhotoGallery: a
    .model({
      // Fotógrafo tiene "delete" en el modelo solo para poder vaciar campos; como aquí
      // le falta, no puede borrar la galería (mismo caso que Ticket).
      clientId: a
        .id()
        .required()
        .authorization((allow) => [
          allow.groups(ADMINS),
          allow.group("fotografo").to(["create", "read", "update"]),
          allow.groups(["community", "creador"]).to(["read"]),
        ]),
      title: a.string().required(), // "Fotoshoot producto diciembre"
      shootDate: a.date(),
      taskId: a.id(), // tarea del calendario del fotoshoot (opcional)
      description: a.string(), // mensaje para el cliente
      // borrador (solo equipo) | publicada (el cliente la ve) | aprobada | cambios
      status: a.string().required(),
      photos: a.ref("GalleryPhoto").array(),
      maxSelections: a.integer(), // cuántas fotos puede elegir el cliente (vacío = sin límite)
      downloadLink: a.string(), // carpeta de Drive con las originales
      clientComment: a.string(),
      clientDecisionAt: a.datetime(),
      publishedAt: a.datetime(),
    })
    .authorization((allow) => [
      allow.groups(ADMINS),
      allow.group("fotografo").to(["create", "read", "update", "delete"]),
      allow.groups(["community", "creador"]).to(["read"]),
    ]),

  // ---------- Métricas automáticas (Meta / TikTok) ----------
  // Cuenta de red social de un cliente de la que se traen métricas. Los tokens
  // NO se guardan aquí: viven en SSM Parameter Store (/simetria/social/...).
  SocialAccount: a
    .model({
      clientId: a.id().required(),
      network: a.string().required(), // instagram | facebook | tiktok
      accountId: a.string(), // id de la cuenta de IG business, página de FB u open_id de TikTok
      accountName: a.string(), // @usuario o nombre de la página
      enabled: a.boolean(),
      lastSyncAt: a.datetime(),
      lastError: a.string(),
    })
    .authorization((allow) => [allow.groups(ADMINS), allow.group("community").to(["read"])]),

  // Trae las métricas del mes de las cuentas conectadas de un cliente.
  socialSync: a
    .mutation()
    .arguments({ clientId: a.string().required(), month: a.string().required() })
    .returns(a.json())
    .authorization((allow) => [allow.groups([...ADMINS, "community"])])
    .handler(a.handler.function(socialMetrics)),

  // Estado de la integración y utilidades de conexión (solo acceso total):
  // action = status | metaAccounts | tiktokAuthUrl
  socialAdmin: a
    .mutation()
    .arguments({ action: a.string().required(), clientId: a.string(), redirectUri: a.string() })
    .returns(a.json())
    .authorization((allow) => [allow.groups(ADMINS)])
    .handler(a.handler.function(socialMetrics)),

  // ---------- Dinero (solo acceso total) ----------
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
      receiptPath: a.string(), // comprobante que subió el cliente (S3, portal/...)
      receiptNote: a.string(),
      receiptAt: a.datetime(),
    })
    .authorization((allow) => [allow.groups(ADMINS)]),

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
      showOnWeb: a.boolean(), // se muestra en /servicios del sitio público
      priceLabel: a.string(), // texto antes del precio, ej. "Desde"
      featured: a.boolean(), // resaltado como "el más pedido" en el sitio
    })
    // El sitio público lee el catálogo (y filtra los que tienen showOnWeb).
    .authorization((allow) => [allow.publicApiKey().to(["read"]), allow.groups(ADMINS)]),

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
    .authorization((allow) => [allow.groups(ADMINS)]),

  // ---------- Contratos (solo acceso total) ----------
  // Texto base con datos entre llaves dobles, ej. {{cliente}} (ver src/lib/admin/contracts.ts)
  ContractTemplate: a
    .model({
      name: a.string().required(),
      body: a.string().required(),
    })
    .authorization((allow) => [allow.groups(ADMINS)]),

  // Firma hecha en el portal o en el admin. La escribe la función "portal", que
  // toma la fecha, la cuenta y la IP de la llamada, no de lo que diga la pantalla.
  ContractSignature: a.customType({
    name: a.string().required(),
    image: a.string().required(), // dibujo en PNG (data URL)
    at: a.datetime().required(),
    userId: a.string(),
    ip: a.string(),
    device: a.string(),
    hash: a.string().required(), // SHA-256 del texto o archivo que firmó
  }),

  // Mientras es borrador, el formato se llena en pantalla con los datos actuales del
  // cliente. Al compartirlo se guarda el texto final en "body" y ya no cambia solo.
  Contract: a
    .model({
      clientId: a.id().required(),
      number: a.string().required(), // CTR-2026-001
      title: a.string().required(),
      source: a.string().required(), // formato | archivo
      // borrador (solo equipo) | enviado | firma_recibida (firmó el cliente, falta la agencia) | firmado | cancelado
      status: a.string().required(),
      date: a.date().required(),
      startDate: a.date(),
      endDate: a.date(),
      quoteId: a.id(), // cotización de donde salen servicios y precios
      packageIds: a.string().array(), // o paquetes del catálogo
      template: a.string(), // formato: texto con los datos entre llaves
      body: a.string(), // formato: texto final que ve el cliente
      signerName: a.string(), // quien firma por el cliente
      filePath: a.string(), // archivo: S3 contratos/{clientId}/...
      fileName: a.string(),
      signedPath: a.string(), // copia firmada (contratos/... del equipo o portal/... del cliente)
      signedName: a.string(),
      clientSignature: a.ref("ContractSignature"),
      agencySignature: a.ref("ContractSignature"),
      signedAt: a.datetime(),
      sharedAt: a.datetime(),
      notes: a.string(), // internas, el cliente no las ve
    })
    .authorization((allow) => [allow.groups(ADMINS)]),

  // ---------- Portal del cliente ----------
  // Los clientes (grupo "cliente") no leen las tablas directamente: todo pasa
  // por la función "portal", que revisa a qué cliente pertenece el usuario y
  // solo devuelve o cambia lo suyo.
  // Acceso al portal de un cliente: el código que la agencia le comparte y los
  // usuarios de Cognito (sub) que ya se ligaron con ese código.
  PortalAccess: a
    .model({
      clientId: a.id().required(),
      code: a.string().required(),
      users: a.string().array(),
      enabled: a.boolean(),
    })
    .authorization((allow) => [allow.groups(ADMINS)]),

  portalData: a
    .query()
    .returns(a.json())
    .authorization((allow) => [allow.group("cliente")])
    .handler(a.handler.function(portal)),

  // Fotos de una galería del cliente, con links temporales para ver y descargar.
  portalGallery: a
    .query()
    .arguments({ id: a.string().required() })
    .returns(a.json())
    .authorization((allow) => [allow.group("cliente")])
    .handler(a.handler.function(portal)),

  portalAction: a
    .mutation()
    .arguments({
      // link | approvePost | requestChanges | attachReceipt | createTicket | commentTicket
      // | selectPhoto | approveGallery | galleryChanges | attachSignedContract | signContract
      action: a.string().required(),
      id: a.string(),
      text: a.string(),
      extra: a.string(),
    })
    .returns(a.json())
    .authorization((allow) => [allow.group("cliente")])
    .handler(a.handler.function(portal)),

  // Firma de la agencia en un contrato ya compartido. version = sharedAt que tenía en pantalla.
  signContractAgency: a
    .mutation()
    .arguments({
      id: a.string().required(),
      name: a.string().required(),
      image: a.string().required(),
      version: a.string().required(),
    })
    .returns(a.json())
    .authorization((allow) => [allow.groups(ADMINS)])
    .handler(a.handler.function(portal)),

  // Avisa por correo al cliente que tiene un contrato por firmar.
  notifyContract: a
    .mutation()
    .arguments({ id: a.string().required() })
    .returns(a.json())
    .authorization((allow) => [allow.groups(ADMINS)])
    .handler(a.handler.function(portal)),

  // Envía un correo (recordatorios de pago, cotizaciones) con SES.
  sendEmail: a
    .mutation()
    .arguments({
      to: a.string().required(),
      subject: a.string().required(),
      body: a.string().required(),
    })
    .returns(a.boolean())
    .authorization((allow) => [allow.groups(ADMINS)])
    .handler(a.handler.function(sendEmail)),
  })
  // Las funciones del portal y de métricas pueden leer y escribir los datos (ellas aplican los permisos)
  .authorization((allow) => [
    allow.resource(portal),
    allow.resource(socialMetrics),
    allow.resource(notifyTask).to(["query"]),
    allow.resource(taskReminder).to(["query", "mutate"]),
  ]);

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
