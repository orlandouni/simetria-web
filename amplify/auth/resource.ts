import { defineAuth } from "@aws-amplify/backend";

/**
 * Autenticación del panel de administración.
 * Grupos:
 *  - admin: acceso total.
 *  - desarrollador: acceso total, igual que admin.
 *  - community: community manager (calendario, reportes, clientes en lectura).
 *  - disenador: diseñadora, acceso total, pero en tareas solo maneja las suyas.
 *  - creador: creador de contenido (calendario, clientes en lectura).
 *  - fotografo: fotógrafo (calendario, fotoshoots, portafolio web, clientes en lectura).
 *  - cliente: clientes de la agencia; solo entran a /portal.
 * El registro público está desactivado en backend.ts: los usuarios se crean
 * desde la consola de Cognito y se agregan a su grupo.
 * @see https://docs.amplify.aws/gen2/build-a-backend/auth
 */
export const auth = defineAuth({
  loginWith: {
    email: {
      // Correo con el código para recuperar la contraseña
      verificationEmailStyle: "CODE",
      verificationEmailSubject: "Tu código de Simetría",
      verificationEmailBody: (createCode) =>
        `Tu código para cambiar la contraseña de Simetría es ${createCode()}. Si no lo pediste, ignora este correo.`,
    },
  },
  groups: ["admin", "desarrollador", "community", "disenador", "creador", "fotografo", "cliente"],
});
