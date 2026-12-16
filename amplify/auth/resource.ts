import { defineAuth } from "@aws-amplify/backend";

/**
 * Autenticación del panel de administración.
 * Solo los usuarios dentro del grupo "admin" pueden usar el panel.
 * El registro público está desactivado en backend.ts: los usuarios se crean
 * desde la consola de Cognito.
 * @see https://docs.amplify.aws/gen2/build-a-backend/auth
 */
export const auth = defineAuth({
  loginWith: {
    email: true,
  },
  groups: ["admin"],
});
