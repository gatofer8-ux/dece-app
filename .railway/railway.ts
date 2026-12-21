// Infraestructura de SADEX en Railway (reemplaza a railway.json, en desuso).
// Generado con `railway config pull` y completado con lo que fijaba railway.json.
// Las variables van con preserve(): sus valores viven solo en Railway, nunca en el repo.
// `railway config plan` es de solo lectura; `railway config apply` cambia producción.
import { defineRailway, github, preserve, project, service, volume } from "railway/iac";

export default defineRailway(() => {
  const deceAppVolume = volume("dece-app-volume", { alerts: { usage: { "100": {}, "80": {}, "95": {} } }, allowOnlineResize: true, region: "ams", sizeMB: 500 });
  const DeceApp = service("Dece-app", {
    source: github("gatofer8-ux/dece-app", { branch: "main", checkSuites: false }),
    // Se construye con el Dockerfile del repo. En el panel el servicio figura con RAILPACK:
    // sin esta línea, el siguiente despliegue dejaría de usar el Dockerfile.
    build: { builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    deploy: { restartPolicyType: "ON_FAILURE", restartPolicyMaxRetries: 10 },
    replicas: { "ams": 1 },
    networking: { privateNetworkEndpoint: "dece-app" },
    volumeMounts: {
      "/data": deceAppVolume,
    },
    env: {
      DATABASE_FILE: preserve(),
      GEMINI_API_KEY: preserve(),
      GROQ_API_KEY: preserve(),
      GROQ_MODEL: preserve(),
      NEXTAUTH_SECRET: preserve(),
      NEXTAUTH_URL: preserve(),
      NEXT_PUBLIC_VAPID_PUBLIC_KEY: preserve(),
      PORT: preserve(),
      VAPID_PRIVATE_KEY: preserve(),
      VAPID_PUBLIC_KEY: preserve(),
      VAPID_SUBJECT: preserve(),
    },
  });

  return project("Dece-app", {
    resources: [DeceApp, deceAppVolume],
  });
});
