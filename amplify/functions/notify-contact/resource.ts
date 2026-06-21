import { defineFunction } from "@aws-amplify/backend";

export const notifyContact = defineFunction({
  name: "notify-contact",
  entry: "./handler.ts",
});