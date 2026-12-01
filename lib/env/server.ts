import { z } from "zod";

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXT_PUBLIC_APP_URL: z.string().url().optional().or(z.literal("")),
  NEXT_PUBLIC_INSFORGE_URL: z.string().url().optional().or(z.literal("")),
  NEXT_PUBLIC_INSFORGE_ANON_KEY: z.string().optional(),
  INSFORGE_URL: z.string().url().optional().or(z.literal("")),
  INSFORGE_API_KEY: z.string().optional(),
  DATA_MODE: z.enum(["auto", "mock", "insforge"]).default("auto"),
  DATABASE_URL: z.string().optional(),
  DATABASE_SERVICE_ROLE_KEY: z.string().optional(),
  AUTH_SECRET: z.string().optional(),
  AUTH_PROVIDER: z.string().default("insforge"),
  WHATSAPP_MODE: z.enum(["mock", "production"]).default("mock"),
  WHATSAPP_VERIFY_TOKEN: z.string().optional(),
  WHATSAPP_ACCESS_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  WHATSAPP_BUSINESS_ACCOUNT_ID: z.string().optional(),
  WHATSAPP_APP_SECRET: z.string().optional(),
  WHATSAPP_GRAPH_API_VERSION: z.string().default("v23.0"),
  FAQ_DRAFT_MODE: z.enum(["on", "off"]).optional(),
  AI_PROVIDER: z.string().default("openrouter"),
  OPENROUTER_API_KEY: z.string().optional(),
  AI_API_KEY: z.string().optional(),
  AI_MODEL: z.string().default("google/gemini-2.5-flash"),
  AI_AUTO_SEND_ENABLED: z.enum(["true", "false"]).default("false"),
  QUEUE_PROVIDER: z.string().default("insforge"),
  CRON_SECRET: z.string().optional()
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function getServerEnv(): ServerEnv {
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`Invalid environment: ${parsed.error.message}`);
  }

  return parsed.data;
}

export function getOpenRouterKey(): string | undefined {
  const env = getServerEnv();
  return env.OPENROUTER_API_KEY || env.AI_API_KEY;
}

export function getOperationalMode() {
  const env = getServerEnv();
  const hasInsForgeAdminEnv = Boolean((env.INSFORGE_URL || env.NEXT_PUBLIC_INSFORGE_URL) && env.INSFORGE_API_KEY);
  return {
    whatsappMode: env.WHATSAPP_MODE,
    aiProvider: env.AI_PROVIDER,
    aiModel: env.AI_MODEL,
    aiAutoSendEnabled: env.AI_AUTO_SEND_ENABLED === "true",
    dataMode: env.DATA_MODE === "auto" ? (hasInsForgeAdminEnv ? "insforge" : "mock") : env.DATA_MODE,
    hasOpenRouterKey: Boolean(getOpenRouterKey()),
    hasInsForgePublicEnv: Boolean(env.NEXT_PUBLIC_INSFORGE_URL && env.NEXT_PUBLIC_INSFORGE_ANON_KEY),
    hasInsForgeAdminEnv
  };
}
