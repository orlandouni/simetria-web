# Métricas automáticas de Instagram, Facebook y TikTok

Los reportes mensuales (`/admin/reportes`) ya traen un panel **Métricas automáticas**.
Mientras no actives nada, solo muestra un aviso y todo se sigue capturando a mano.
Cuando actives Meta y/o TikTok, el botón **Traer [mes]** llena los números solos;
lo que la plataforma no da (por ejemplo, alcance en TikTok) se queda para capturarlo a mano.

Los tokens **no** van en el código ni en la base de datos: viven en
**AWS Systems Manager → Parameter Store** (región `us-east-1`), bajo `/simetria/social/`.
La función `social-metrics` los lee cada vez, así que no hay que volver a desplegar al cambiarlos.

| Parámetro | Tipo | Qué es |
|---|---|---|
| `/simetria/social/META_ACCESS_TOKEN` | SecureString | Token de un *usuario del sistema* del Business Manager de Simetría |
| `/simetria/social/TIKTOK_CLIENT_KEY` | SecureString | Client key de tu app de TikTok |
| `/simetria/social/TIKTOK_CLIENT_SECRET` | SecureString | Client secret de tu app de TikTok |
| `/simetria/social/tiktok/<clientId>` | SecureString | Lo crea solo la función al conectar cada cliente. No lo toques. |

## Activar Meta (Instagram + Facebook)

1. Crea tu cuenta en <https://developers.facebook.com> y una app tipo **Business**.
2. En tu **Business Manager** (business.facebook.com): cada cliente comparte contigo su página de
   Facebook y su Instagram profesional (Configuración → Cuentas → Páginas → *Solicitar acceso*).
3. En Business Manager → Usuarios → **Usuarios del sistema**: crea uno (rol Admin), asígnale las
   páginas e Instagram de tus clientes y la app.
4. **Generar token** con estos permisos: `pages_show_list`, `pages_read_engagement`, `read_insights`,
   `instagram_basic`, `instagram_manage_insights`, `business_management`. Elige que **no caduque**.
5. En la consola de AWS → Systems Manager → Parameter Store → *Create parameter*:
   nombre `/simetria/social/META_ACCESS_TOKEN`, tipo **SecureString**, valor = el token.
6. En el admin: Reportes → elige cliente → **Cuentas** → *Buscar cuentas en Meta* → *Usar Instagram / Usar Facebook*.

## Activar TikTok

1. Crea tu cuenta en <https://developers.tiktok.com> y una app con **Login Kit** (web).
2. Pide los scopes `user.info.basic`, `user.info.stats` y `video.list` (TikTok revisa la app; tarda unos días).
3. **Redirect URI**: la URL de la función que sale en `amplify_outputs.json` → `custom.socialCallbackUrl`
   (algo como `https://xxxx.lambda-url.us-east-1.on.aws/`). Pégala tal cual, con la `/` final.
   También la ves en la consola de Lambda → función `social-metrics` → *Function URL*.
4. Guarda en Parameter Store `/simetria/social/TIKTOK_CLIENT_KEY` y `/simetria/social/TIKTOK_CLIENT_SECRET` (SecureString).
5. En el admin: Reportes → cliente → **Cuentas** → *Generar link de conexión*. Mándale el link al cliente;
   entra con su TikTok, acepta y queda conectado (el link vale 30 minutos).

## Qué trae cada red

| Campo del reporte | Instagram | Facebook | TikTok |
|---|---|---|---|
| Seguidores al cierre | `followers_count` (al momento de traerlo) | `followers_count` | `follower_count` |
| Alcance | `reach` | `page_total_media_view_unique` | — (a mano) |
| Impresiones / vistas | `views` | `page_media_view` | vistas de los videos publicados en el mes |
| Interacciones | `total_interactions` | `page_post_engagements` | likes + comentarios + compartidos de esos videos |
| Visitas al perfil | `profile_views` si Meta lo da | `page_views_total` | — (a mano) |

- **Seguidores al inicio** se toma del cierre del reporte del mes anterior, como antes.
- Los seguidores son los de *hoy*: trae las métricas los primeros días del mes siguiente.
- Meta renombra métricas seguido. Si una sale vacía, revisa su changelog y cambia el nombre en
  `amplify/functions/social-metrics/handler.ts`. La versión de la Graph API (`v25.0`) está en
  `amplify/functions/social-metrics/resource.ts`.
