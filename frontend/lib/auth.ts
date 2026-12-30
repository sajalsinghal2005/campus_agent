import { betterAuth } from "better-auth";
import { DatabaseSync } from "node:sqlite";
import nodemailer from "nodemailer";

// This module runs on the server only. Keep the database outside public/.
const database = new DatabaseSync(
  process.env.AUTH_DATABASE_PATH || "resolve-auth.sqlite"
);

export const passwordResetEnabled = Boolean(
  process.env.SMTP_HOST &&
  process.env.SMTP_PORT &&
  process.env.SMTP_USER &&
  process.env.SMTP_PASSWORD &&
  process.env.SMTP_FROM
);

const smtpPort = Number(process.env.SMTP_PORT || 587);
const mailer = passwordResetEnabled
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: smtpPort,
      secure: smtpPort === 465,
      requireTLS: smtpPort !== 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD,
      },
    })
  : undefined;

export const auth = betterAuth({
  database,
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
    // Local prototype only. Configure email verification before public use.
    requireEmailVerification: false,
    revokeSessionsOnPasswordReset: true,
    ...(mailer
      ? {
          sendResetPassword: async ({ user, url }: {
            user: { email: string };
            url: string;
          }) => {
            // Persistent Node server: send asynchronously so account existence
            // does not determine the request duration.
            void mailer.sendMail({
              from: process.env.SMTP_FROM,
              to: user.email,
              subject: "Reset your Resolve password",
              text: "Use this link to reset your password:\n\n" + url +
                "\n\nIf you did not request this, ignore this message.",
            }).catch(() => console.error("Password reset email delivery failed."));
          },
        }
      : {}),
  },
  rateLimit: { enabled: true },
});
