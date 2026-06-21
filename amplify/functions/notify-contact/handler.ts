import type { DynamoDBStreamHandler } from "aws-lambda";
import { SESClient, SendEmailCommand } from "@aws-sdk/client-ses";

const ses = new SESClient({});

export const handler: DynamoDBStreamHandler = async (event) => {
  for (const record of event.Records) {
    if (record.eventName !== "INSERT") continue;
    const newImage = record.dynamodb?.NewImage;
    if (!newImage) continue;

    const name = newImage.name?.S ?? "Sin nombre";
    const email = newImage.email?.S ?? "Sin correo";
    const message = newImage.message?.S ?? "";

    await ses.send(
      new SendEmailCommand({
        Source: "orlandito.bjz@gmail.com",
        Destination: { ToAddresses: ["orlandito.bjz@gmail.com"] },
        Message: {
          Subject: { Data: `Nuevo mensaje de contacto: ${name}` },
          Body: {
            Text: {
              Data: `Nombre: ${name}\nCorreo: ${email}\n\nMensaje:\n${message}`,
            },
          },
        },
      })
    );
  }
};