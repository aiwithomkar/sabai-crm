import { NextRequest, NextResponse } from "next/server";
import { processAiReplyForBundle } from "@/lib/ai/chatbot";
import { getServerEnv } from "@/lib/env/server";
import { getConversationBundle, ingestInboundMessage, ingestStatusEvent } from "@/lib/data/repository";
import { verifyMetaSignature } from "@/lib/whatsapp/signature";
import { parseWhatsAppWebhook } from "@/lib/whatsapp/webhook";

export async function GET(request: NextRequest) {
  const env = getServerEnv();
  const searchParams = request.nextUrl.searchParams;
  const mode = searchParams.get("hub.mode");
  const verifyToken = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");
  const expectedToken = env.WHATSAPP_VERIFY_TOKEN || (env.WHATSAPP_MODE === "mock" ? "mock_verify_token" : undefined);

  if (mode === "subscribe" && challenge && verifyToken && expectedToken && verifyToken === expectedToken) {
    return new NextResponse(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" }
    });
  }

  return NextResponse.json({ error: "WhatsApp webhook verification failed." }, { status: 403 });
}

export async function POST(request: NextRequest) {
  const env = getServerEnv();
  const rawBody = await request.text();

  if (env.WHATSAPP_MODE === "production") {
    const validSignature = verifyMetaSignature(rawBody, request.headers.get("x-hub-signature-256"), env.WHATSAPP_APP_SECRET);
    if (!validSignature) {
      return NextResponse.json({ error: "Invalid Meta webhook signature." }, { status: 401 });
    }
  }

  const payload = JSON.parse(rawBody);
  const parsed = parseWhatsAppWebhook(payload);
  const inbound = await Promise.all(parsed.inboundMessages.map((message) => ingestInboundMessage(message)));
  const statuses = await Promise.all(parsed.statusEvents.map((status) => ingestStatusEvent(status)));
  let chatbotProcessed = 0;

  if (env.AI_AUTO_SEND_ENABLED === "true") {
    for (const item of inbound) {
      if (item.deduped) {
        continue;
      }

      const bundle = await getConversationBundle(item.message.conversationId);
      if (!bundle) {
        continue;
      }

      const result = await processAiReplyForBundle(bundle);
      if (result.status !== "blocked") {
        chatbotProcessed += 1;
      }
    }
  }

  return NextResponse.json({
    ok: true,
    mode: env.WHATSAPP_MODE,
    inbound: inbound.length,
    deduped: inbound.filter((item) => item.deduped).length,
    statuses: statuses.length,
    chatbotProcessed
  });
}
