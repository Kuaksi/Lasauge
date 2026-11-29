import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/lib/server/db";
import { emailLayout, sendMail } from "@/lib/server/mailer";
import { clientIp, rateLimit } from "@/lib/server/rate-limit";
import { hashPassword, isCommonPassword, verifyPassword } from "./passwords";

const appUrl = process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const isProd = process.env.NODE_ENV === "production";

/** Auth endpoints that get an IP+email rate limit of 5 attempts / 15 minutes. */
const LIMITED_PATHS = new Set(["/sign-in/email", "/sign-up/email", "/request-password-reset", "/reset-password", "/send-verification-email"]);
const RATE_MAX = Number(process.env.AUTH_RATE_LIMIT_MAX ?? 5);
const RATE_WINDOW_MS = 15 * 60 * 1000;

const adminEmails = new Set(
  (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean),
);

export const auth = betterAuth({
  appName: "Lasauge",
  baseURL: appUrl,
  secret: process.env.BETTER_AUTH_SECRET,
  database: prismaAdapter(db, { provider: "postgresql" }),
  user: {
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "user", input: false },
    },
    changeEmail: {
      enabled: true,
      // The new address must be verified before it replaces the old one.
      sendChangeEmailConfirmation: async ({ user, newEmail, url }) => {
        await sendMail({
          to: user.email,
          subject: "Confirm your Lasauge email change",
          text: `Someone (hopefully you) asked to change your Lasauge email to ${newEmail}. Confirm here: ${url}`,
          html: emailLayout("Confirm email change", `Change your Lasauge email to <b>${newEmail}</b>?`, { label: "Confirm change", url }),
        });
      },
    },
    deleteUser: { enabled: true },
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
    requireEmailVerification: false, // they can play; leaderboards require verification
    revokeSessionsOnPasswordReset: true,
    password: { hash: hashPassword, verify: verifyPassword },
    sendResetPassword: async ({ user, url }) => {
      await sendMail({
        to: user.email,
        subject: "Reset your Lasauge password",
        text: `Reset your password here (valid for 1 hour): ${url}\nIf you didn't ask for this, ignore this email.`,
        html: emailLayout("Reset your password", "Tap below to choose a new password. The link is valid for 1 hour.", { label: "Reset password", url }),
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60 * 24,
    sendVerificationEmail: async ({ user, url }) => {
      await sendMail({
        to: user.email,
        subject: "Verify your Lasauge email",
        text: `Welcome, adventurer! Verify your email to join the leaderboards: ${url}`,
        html: emailLayout("Verify your email", "Welcome, adventurer! Verify your email so your daily runs count on the leaderboards.", { label: "Verify email", url }),
      });
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    freshAge: 60 * 10,
  },
  advanced: {
    useSecureCookies: isProd,
    defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: isProd },
    cookiePrefix: "lasauge",
  },
  // Better Auth's own per-IP limiter on top of our IP+email limiter.
  rateLimit: {
    enabled: process.env.DISABLE_AUTH_RATE_LIMIT !== "1",
    window: 60,
    max: 100,
    storage: "database",
    modelName: "authRateLimit",
    // Our IP+email limiter (hooks.before) is the strict one; these per-IP caps stop floods.
    customRules: {
      "/sign-in/email": { window: 60, max: 20 },
      "/sign-up/email": { window: 60, max: 20 },
      "/request-password-reset": { window: 60, max: 10 },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => ({
          data: { ...user, role: adminEmails.has(user.email.toLowerCase()) ? "admin" : "user" },
        }),
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const body = (ctx.body ?? {}) as Record<string, unknown>;
      if (LIMITED_PATHS.has(ctx.path) && process.env.DISABLE_AUTH_RATE_LIMIT !== "1") {
        const ip = ctx.request ? clientIp(ctx.request.headers) : "unknown";
        const email = typeof body.email === "string" ? body.email.toLowerCase().trim() : "-";
        const limit = await rateLimit(`auth:${ctx.path}:${ip}:${email}`, RATE_MAX, RATE_WINDOW_MS);
        if (!limit.ok) {
          throw new APIError("TOO_MANY_REQUESTS", {
            message: `Too many attempts. Try again in ${Math.ceil(limit.retryAfter / 60)} minutes.`,
          });
        }
      }
      if (ctx.path === "/sign-up/email" && body.acceptTerms !== true) {
        throw new APIError("BAD_REQUEST", { message: "You must accept the Terms to create an account." });
      }
      const newPassword =
        ctx.path === "/sign-up/email" ? body.password : ctx.path === "/reset-password" || ctx.path === "/change-password" ? body.newPassword : undefined;
      if (typeof newPassword === "string" && isCommonPassword(newPassword)) {
        throw new APIError("BAD_REQUEST", { message: "That password is too common. Pick something harder to guess." });
      }
    }),
  },
  plugins: [nextCookies()],
});

export type AuthSession = typeof auth.$Infer.Session;
