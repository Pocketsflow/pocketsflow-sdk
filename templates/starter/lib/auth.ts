import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { appUrl, catalog } from "./catalog";
import { databaseType, db } from "./db";
import { sendEmail } from "./email";

const social = (name: "GOOGLE" | "GITHUB") => {
  const clientId = process.env[`${name}_CLIENT_ID`];
  const clientSecret = process.env[`${name}_CLIENT_SECRET`];
  return clientId && clientSecret ? { clientId, clientSecret } : undefined;
};
const google = social("GOOGLE");
const github = social("GITHUB");

/** The buttons the sign-in page shows. */
export const socialProviders = [...(google ? ["google" as const] : []), ...(github ? ["github" as const] : [])];

export const auth = betterAuth({
  appName: catalog.name,
  baseURL: appUrl(),
  database: { db, type: databaseType },
  emailAndPassword: {
    enabled: true,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: `Reset your ${catalog.name} password`,
        text: `Pick a new password here:\n\n${url}\n\nIf you didn't ask for this, ignore this email.`,
      });
    },
  },
  socialProviders: { ...(google ? { google } : {}), ...(github ? { github } : {}) },
  plugins: [nextCookies()], // keep this one last
});
