import { createAdminClient } from "@insforge/sdk";
import { getServerEnv } from "@/lib/env/server";

export function createInsForgeAdminClient() {
  const env = getServerEnv();
  const baseUrl = env.INSFORGE_URL || env.NEXT_PUBLIC_INSFORGE_URL;

  if (!baseUrl || !env.INSFORGE_API_KEY) {
    return null;
  }

  return createAdminClient({
    baseUrl,
    apiKey: env.INSFORGE_API_KEY
  });
}

export function shouldUseInsForgeData() {
  const env = getServerEnv();
  if (env.DATA_MODE === "mock") {
    return false;
  }
  if (env.DATA_MODE === "insforge") {
    return true;
  }

  return Boolean((env.INSFORGE_URL || env.NEXT_PUBLIC_INSFORGE_URL) && env.INSFORGE_API_KEY);
}
