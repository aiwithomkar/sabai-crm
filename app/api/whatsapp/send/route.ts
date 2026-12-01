import { NextResponse } from "next/server";
import { z } from "zod";
import { getConversationBundle, addOutboundMessage } from "@/lib/data/repository";
import { evaluateFreeformSend } from "@/lib/policy/whatsapp";
import { sendWhatsAppText } from "@/lib/whatsapp/client";

const sendSchema = z.object({
  conversationId: z.string().min(1),
  body: z.string().min(1).max(4096)
});

export async function POST(request: Request) {
  const body = sendSchema.parse(await request.json());
  const bundle = await getConversationBundle(body.conversationId);
  if (!bundle) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  }

  const policy = evaluateFreeformSend(bundle.contact);
  if (!policy.allowed) {
    return NextResponse.json({ error: policy.message, policy }, { status: 409 });
  }

  const sent = await sendWhatsAppText({
    to: bundle.contact.waId,
    body: body.body
  });
  const message = await addOutboundMessage({
    conversationId: body.conversationId,
    body: body.body,
    senderType: "human",
    whatsappMessageId: sent.id
  });

  return NextResponse.json({ data: message, policy, sendMode: sent.mode });
}
