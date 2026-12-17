import { defineFunction } from "@aws-amplify/backend";

/**
 * Métricas automáticas de redes (Meta: Instagram + Facebook, y TikTok).
 * Los tokens se leen de SSM Parameter Store (ver README-metricas.md). Si no
 * están configurados, la función responde "no configurado" y los reportes se
 * siguen capturando a mano.
 */
export const socialMetrics = defineFunction({
  name: "social-metrics",
  entry: "./handler.ts",
  timeoutSeconds: 60,
  // Resolver de la API: va en el stack de datos (evita dependencias circulares)
  resourceGroupName: "data",
  environment: {
    // A dónde regresa el navegador después de conectar TikTok
    SITE_URL: "https://simetria-agencia.com",
    // Versión de la Graph API de Meta. Súbela cuando Meta retire esta versión.
    META_GRAPH_VERSION: "v25.0",
  },
});
