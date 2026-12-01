import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { extractLeadUpdate } from "@/lib/ai/lead-extraction";
import type { Contact, Conversation, ConversationBundle, Message } from "@/lib/types";

const originalOpenRouterKey = process.env.OPENROUTER_API_KEY;
const originalAiApiKey = process.env.AI_API_KEY;

function contact(overrides: Partial<Contact> = {}): Contact {
  return {
    id: "contact",
    waId: "12025550199",
    phoneE164: "+12025550199",
    displayName: "Test Customer",
    source: "WhatsApp inbound",
    handoffStatus: "not_ready",
    leadOrigin: "organic",
    leadStage: "new",
    leadScore: 30,
    optedInMarketing: false,
    optedInUtility: true,
    optedOut: false,
    createdAt: "2026-06-16T10:00:00.000Z",
    updatedAt: "2026-06-16T10:00:00.000Z",
    ...overrides
  };
}

function conversation(): Conversation {
  return {
    id: "conversation",
    contactId: "contact",
    channel: "whatsapp",
    status: "open",
    aiEnabled: true,
    aiMode: "draft",
    humanTakeover: false,
    priority: "normal",
    lastMessageAt: "2026-06-16T10:00:00.000Z",
    lastMessagePreview: "Need website pricing",
    unreadCount: 1,
    createdAt: "2026-06-16T10:00:00.000Z",
    updatedAt: "2026-06-16T10:00:00.000Z"
  };
}

function inbound(body: string): Message {
  return {
    id: "message",
    conversationId: "conversation",
    contactId: "contact",
    channel: "whatsapp",
    direction: "inbound",
    senderType: "customer",
    whatsappMessageId: "wamid.test",
    messageType: "text",
    body,
    status: "received",
    createdAt: "2026-06-16T10:00:00.000Z"
  };
}

function bundle(body: string, contactOverrides: Partial<Contact> = {}): ConversationBundle {
  return {
    contact: contact(contactOverrides),
    conversation: conversation(),
    messages: [inbound(body)],
    notes: [],
    aiUsage: {
      runCount: 0,
      providerCostRunCount: 0,
      estimatedCostRunCount: 0,
      fallbackRunCount: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      reasoningTokens: 0,
      cachedTokens: 0,
      cacheWriteTokens: 0,
      costCredits: 0,
      costUsd: 0
    }
  };
}

beforeEach(() => {
  process.env.OPENROUTER_API_KEY = "";
  process.env.AI_API_KEY = "";
});

afterEach(() => {
  process.env.OPENROUTER_API_KEY = originalOpenRouterKey;
  process.env.AI_API_KEY = originalAiApiKey;
});

describe("lead extraction", () => {
  it("marks a qualified WhatsApp lead ready for handoff when call slot is known", async () => {
    const result = await extractLeadUpdate({
      bundle: bundle("I need a business website for my clinic. Can we do a call tomorrow afternoon?"),
      assistantReply: "Sure, I can help with a clinic website and appointment flow."
    });

    expect(result.usedFallback).toBe(true);
    expect(result.update.businessType).toBe("Clinic/healthcare");
    expect(result.update.serviceInterest).toBe("Business website");
    expect(result.update.preferredContact).toBe("WhatsApp");
    expect(result.update.handoffStatus).toBe("ready");
    expect(result.update.leadStage).toBe("qualified");
    expect(result.shouldEscalate).toBe(true);
  });

  it("marks not interested replies as lost and opted out of AI follow-up", async () => {
    const result = await extractLeadUpdate({
      bundle: bundle("No thanks, not interested"),
      assistantReply: "Thanks for letting us know."
    });

    expect(result.update.leadStage).toBe("lost");
    expect(result.update.optedOut).toBe(true);
    expect(result.update.handoffStatus).toBe("not_ready");
    expect(result.shouldEscalate).toBe(false);
  });
});
