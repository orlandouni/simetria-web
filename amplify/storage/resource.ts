import { defineStorage } from "@aws-amplify/backend";

export const storage = defineStorage({
  name: "simetriaMedia",
  access: (allow) => ({
    "portafolio/*": [
      allow.guest.to(["read"]),
      allow.authenticated.to(["read", "write", "delete"]),
    ],
  }),
});