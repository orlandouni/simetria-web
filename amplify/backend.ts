import { defineBackend } from "@aws-amplify/backend";
import { Policy, PolicyStatement } from "aws-cdk-lib/aws-iam";
import { DynamoEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { StartingPosition } from "aws-cdk-lib/aws-lambda";
import { auth } from "./auth/resource";
import { data } from "./data/resource";
import { storage } from "./storage/resource";
import { notifyContact } from "./functions/notify-contact/resource";
import { sendEmail } from "./functions/send-email/resource";
import { portal } from "./functions/portal/resource";

const backend = defineBackend({
  auth,
  data,
  storage,
  notifyContact,
  sendEmail,
  portal,
});

// Desactivar el registro público: solo un administrador puede crear usuarios
// desde la consola de Cognito. Así nadie puede crearse una cuenta por su cuenta.
backend.auth.resources.cfnResources.cfnUserPool.adminCreateUserConfig = {
  allowAdminCreateUserOnly: true,
};

// La API key original venció y AppSync la borró, así que CloudFormation ya no
// puede actualizarla. Con un ID lógico nuevo se crea una llave nueva en su lugar.
backend.data.resources.cfnResources.cfnApiKey?.overrideLogicalId(
  "amplifyDataGraphQLAPIDefaultApiKey2026"
);

backend.notifyContact.resources.lambda.role?.attachInlinePolicy(
  new Policy(backend.notifyContact.resources.lambda, "SesSendPolicy", {
    statements: [
      new PolicyStatement({
        actions: ["ses:SendEmail", "ses:SendRawEmail"],
        resources: ["*"],
      }),
    ],
  })
);

backend.sendEmail.resources.lambda.role?.attachInlinePolicy(
  new Policy(backend.sendEmail.resources.lambda, "SesSendPolicy", {
    statements: [
      new PolicyStatement({
        actions: ["ses:SendEmail", "ses:SendRawEmail"],
        resources: ["*"],
      }),
    ],
  })
);

// El portal firma links temporales de los artes para que el cliente los vea,
// y lee los comprobantes. Solo lectura del bucket.
backend.storage.resources.bucket.grantRead(backend.portal.resources.lambda);
backend.portal.addEnvironment("MEDIA_BUCKET", backend.storage.resources.bucket.bucketName);
// Datos para pagar que se muestran en el portal (edítalos aquí)
backend.portal.addEnvironment(
  "PAYMENT_INFO",
  "Transferencia a: [Banco] · CLABE [000000000000000000] · A nombre de [Titular]. Envía tu comprobante desde este portal."
);

const contactTable = backend.data.resources.tables["ContactSubmission"];
backend.notifyContact.resources.lambda.addEventSource(
  new DynamoEventSource(contactTable, {
    startingPosition: StartingPosition.LATEST,
  })
);