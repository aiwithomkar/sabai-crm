import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env/server";
import { syncTemplatesFromMeta } from "@/lib/data/repository";

function extractBody(components: Array<Record<string, unknown>> | undefined) {
  const body = components?.find((component) => component.type === "BODY");
  return typeof body?.text === "string" ? body.text : "";
}

function extractVariables(body: string) {
  const matches = [...body.matchAll(/\{\{(\d+)\}\}/g)].map((match) => Number(match[1]));
  const unique = [...new Set(matches)].sort((left, right) => left - right);
  return unique.map((index) => `var_${index}`);
}

export async function POST() {
  const env = getServerEnv();
  if (!env.WHATSAPP_ACCESS_TOKEN || !env.WHATSAPP_BUSINESS_ACCOUNT_ID) {
    return NextResponse.json({ error: "Missing WhatsApp credentials for template sync." }, { status: 400 });
  }

  const url = new URL(`https://graph.facebook.com/${env.WHATSAPP_GRAPH_API_VERSION}/${env.WHATSAPP_BUSINESS_ACCOUNT_ID}/message_templates`);
  url.searchParams.set("fields", "id,name,status,category,language,components");
  url.searchParams.set("limit", "100");

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`
    }
  });

  const payload = await response.json();
  if (!response.ok) {
    return NextResponse.json({ error: payload?.error?.message || "Meta template sync failed." }, { status: response.status });
  }

  const templates = (payload.data || []).map((template: Record<string, unknown>) => {
    const body = extractBody(template.components as Array<Record<string, unknown>> | undefined);
    return {
      name: String(template.name),
      language: String(template.language),
      category: String(template.category || "utility"),
      status: String(template.status || "pending"),
      body,
      variablesSchema: extractVariables(body),
      metaTemplateId: typeof template.id === "string" ? template.id : undefined
    };
  });

  const synced = await syncTemplatesFromMeta(templates);
  return NextResponse.json({
    ok: true,
    count: synced.length,
    data: synced
  });
}
