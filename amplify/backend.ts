import { defineBackend } from "@aws-amplify/backend";
import { Policy, PolicyStatement } from "aws-cdk-lib/aws-iam";
import { DynamoEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { FunctionUrlAuthType, StartingPosition } from "aws-cdk-lib/aws-lambda";
import { Stack } from "aws-cdk-lib";
import { auth } from "./auth/resource";
import { data } from "./data/resource";
import { storage } from "./storage/resource";
import { notifyContact } from "./functions/notify-contact/resource";
import { sendEmail } from "./functions/send-email/resource";
import { portal } from "./functions/portal/resource";
import { socialMetrics } from "./functions/social-metrics/resource";
import { notifyTask } from "./functions/notify-task/resource";
import { taskReminder } from "./functions/task-reminder/resource";

const backend = defineBackend({
  auth,
  data,
  storage,
  notifyContact,
  sendEmail,
  portal,
  socialMetrics,
  notifyTask,
  taskReminder,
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
// y guarda el PDF de los contratos que se firman en el portal.
backend.storage.resources.bucket.grantPut(backend.portal.resources.lambda, "contratos/*");
// Avisa por correo de los contratos: por firmar, firmados por el cliente y completos
backend.portal.resources.lambda.role?.attachInlinePolicy(
  new Policy(backend.portal.resources.lambda, "SesSendPolicy", {
    statements: [new PolicyStatement({ actions: ["ses:SendEmail", "ses:SendRawEmail"], resources: ["*"] })],
  })
);
// Datos para pagar que se muestran en el portal (edítalos aquí)
backend.portal.addEnvironment(
  "PAYMENT_INFO",
  "Transferencia a: [Banco] · CLABE [000000000000000000] · A nombre de [Titular]. Envía tu comprobante desde este portal."
);

// ---------- Métricas de redes (Meta / TikTok) ----------
// Los tokens viven en SSM Parameter Store bajo /simetria/social/ (ver
// README-metricas.md). La función los lee y guarda ahí los tokens de TikTok.
const socialLambda = backend.socialMetrics.resources.lambda;
const socialStack = Stack.of(socialLambda);
socialLambda.addToRolePolicy(
  new PolicyStatement({
    actions: ["ssm:GetParameter", "ssm:PutParameter"],
    resources: [`arn:aws:ssm:${socialStack.region}:${socialStack.account}:parameter/simetria/social/*`],
  })
);
// URL pública a la que TikTok regresa después de que el cliente autoriza.
// La protege un "state" firmado; sin él responde 400.
const socialUrl = socialLambda.addFunctionUrl({ authType: FunctionUrlAuthType.NONE });
backend.addOutput({ custom: { socialCallbackUrl: socialUrl.url } });

const contactTable = backend.data.resources.tables["ContactSubmission"];
backend.notifyContact.resources.lambda.addEventSource(
  new DynamoEventSource(contactTable, {
    startingPosition: StartingPosition.LATEST,
  })
);

// Correos de tareas: aviso al asignarla, recordatorio 24 horas antes y
// confirmación a quien la dejó cuando se termina
backend.notifyTask.resources.lambda.role?.attachInlinePolicy(
  new Policy(backend.notifyTask.resources.lambda, "SesSendPolicy", {
    statements: [new PolicyStatement({ actions: ["ses:SendEmail", "ses:SendRawEmail"], resources: ["*"] })],
  })
);
backend.taskReminder.resources.lambda.role?.attachInlinePolicy(
  new Policy(backend.taskReminder.resources.lambda, "SesSendPolicy", {
    statements: [new PolicyStatement({ actions: ["ses:SendEmail", "ses:SendRawEmail"], resources: ["*"] })],
  })
);
backend.notifyTask.resources.lambda.addEventSource(
  new DynamoEventSource(backend.data.resources.tables["Task"], {
    startingPosition: StartingPosition.LATEST,
    retryAttempts: 2,
  })
);
