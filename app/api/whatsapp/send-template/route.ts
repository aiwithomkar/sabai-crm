import { NextResponse } from "next/server";
import { z } from "zod";
import { addOutboundMessage, getConversationBundle, getTemplates } from "@/lib/data/repository";
import { evaluateTemplateSend } from "@/lib/policy/whatsapp";
import { sendWhatsAppTemplate } from "@/lib/whatsapp/client";

const sendTemplateSchema = z.object({
  conversationId: z.string().min(1),
  templateId: z.string().min(1),
  variables: z.record(z.string(), z.string()).default({})
});

function renderTemplate(body: string, variables: Record<string, string>, schema: string[]) {
  return schema.reduce((text, key, index) => text.replaceAll(`{{${index + 1}}}`, variables[key] || `[${key}]`), body);
}

export async function POST(request: Request) {
  const body = sendTemplateSchema.parse(await request.json());
  const bundle = await getConversationBundle(body.conversationId);
  if (!bundle) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  }

  const template = (await getTemplates()).find((item) => item.id === body.templateId);
  if (!template) {
    return NextResponse.json({ error: "Template not found." }, { status: 404 });
  }

  if (template.status !== "approved") {
    return NextResponse.json({ error: "Only approved templates can be sent." }, { status: 409 });
  }

  const policy = evaluateTemplateSend(bundle.contact, template.category);
  if (!policy.allowed) {
    return NextResponse.json({ error: policy.message, policy }, { status: 409 });
  }

  const renderedBody = renderTemplate(template.body, body.variables, template.variablesSchema);
  const sent = await sendWhatsAppTemplate({
    to: bundle.contact.waId,
    templateName: template.name,
    language: template.language,
    variables: body.variables
  });
  const message = await addOutboundMessage({
    conversationId: body.conversationId,
    body: renderedBody,
    senderType: "human",
    whatsappMessageId: sent.id,
    templateName: template.name,
    templateLanguage: template.language,
    templateVariables: body.variables
  });

  return NextResponse.json({ data: message, policy, sendMode: sent.mode });
}
