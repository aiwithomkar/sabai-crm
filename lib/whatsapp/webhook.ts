import { z } from "zod";
import { detectAiStopIntent, detectOptOut } from "@/lib/policy/whatsapp";
import type { MessageType } from "@/lib/types";

const whatsappWebhookSchema = z.object({
  object: z.string().optional(),
  entry: z
    .array(
      z.object({
        id: z.string().optional(),
        changes: z.array(
          z.object({
            field: z.string().optional(),
            value: z.record(z.string(), z.unknown())
          })
        )
      })
    )
    .default([])
});

export type ParsedInboundMessage = {
  whatsappMessageId: string;
  waId: string;
  phoneE164: string;
  profileName?: string;
  timestamp: string;
  messageType: MessageType;
  body: string;
  rawPayload: unknown;
  optOutReason?: string;
  aiStopReason?: string;
};

export type ParsedStatusEvent = {
  whatsappMessageId: string;
  status: string;
  timestamp?: string;
  pricingCategory?: string;
  conversationIdFromMeta?: string;
  rawPayload: unknown;
};

export type ParsedWhatsAppWebhook = {
  inboundMessages: ParsedInboundMessage[];
  statusEvents: ParsedStatusEvent[];
};

function timestampToIso(timestamp: unknown): string {
  if (typeof timestamp === "string" && /^\d+$/.test(timestamp)) {
    return new Date(Number(timestamp) * 1000).toISOString();
  }

  return new Date().toISOString();
}

function getMessageBody(message: Record<string, unknown>): string {
  if (message.type === "text") {
    const text = message.text as { body?: unknown } | undefined;
    return typeof text?.body === "string" ? text.body : "";
  }

  if (message.type === "button") {
    const button = message.button as { text?: unknown } | undefined;
    return typeof button?.text === "string" ? button.text : "[button response]";
  }

  if (message.type === "interactive") {
    return "[interactive response]";
  }

  return `[${String(message.type || "unknown")} message]`;
}

function toMessageType(type: unknown): MessageType {
  const value = typeof type === "string" ? type : "unknown";
  if (["text", "image", "document", "audio", "video", "button", "interactive", "template"].includes(value)) {
    return value as MessageType;
  }

  return "unknown";
}

export function parseWhatsAppWebhook(payload: unknown): ParsedWhatsAppWebhook {
  const parsed = whatsappWebhookSchema.parse(payload);
  const inboundMessages: ParsedInboundMessage[] = [];
  const statusEvents: ParsedStatusEvent[] = [];

  for (const entry of parsed.entry) {
    for (const change of entry.changes) {
      const value = change.value as {
        contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
        messages?: Array<Record<string, unknown>>;
        statuses?: Array<Record<string, unknown>>;
      };

      for (const message of value.messages || []) {
        const waId = typeof message.from === "string" ? message.from : value.contacts?.[0]?.wa_id;
        const id = typeof message.id === "string" ? message.id : undefined;
        if (!waId || !id) {
          continue;
        }

        const body = getMessageBody(message);
        inboundMessages.push({
          whatsappMessageId: id,
          waId,
          phoneE164: waId.startsWith("+") ? waId : `+${waId}`,
          profileName: value.contacts?.[0]?.profile?.name,
          timestamp: timestampToIso(message.timestamp),
          messageType: toMessageType(message.type),
          body,
          rawPayload: message,
          optOutReason: detectOptOut(body),
          aiStopReason: detectAiStopIntent(body)
        });
      }

      for (const status of value.statuses || []) {
        const id = typeof status.id === "string" ? status.id : undefined;
        if (!id) {
          continue;
        }

        const conversation = status.conversation as { id?: unknown } | undefined;
        const pricing = status.pricing as { category?: unknown } | undefined;
        statusEvents.push({
          whatsappMessageId: id,
          status: typeof status.status === "string" ? status.status : "unknown",
          timestamp: timestampToIso(status.timestamp),
          pricingCategory: typeof pricing?.category === "string" ? pricing.category : undefined,
          conversationIdFromMeta: typeof conversation?.id === "string" ? conversation.id : undefined,
          rawPayload: status
        });
      }
    }
  }

  return { inboundMessages, statusEvents };
}
