import { findFaq } from "./faq";
import { getOperationalMode, getOpenRouterKey, getServerEnv } from "@/lib/env/server";
import type { AiUsageSource, Contact, Conversation, Message, Note } from "@/lib/types";

export type DraftReplyInput = {
  contact: Contact;
  conversation: Conversation;
  messages: Message[];
  notes: Note[];
};

export type DraftReplyResult = {
  outputText: string;
  model: string;
  promptVersion: string;
  latencyMs: number;
  usedFallback: boolean;
  reviewOnly?: boolean;
  providerGenerationId?: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  reasoningTokens: number;
  cachedTokens: number;
  cacheWriteTokens: number;
  aiCostCredits: number;
  aiCostUsd: number;
  usageSource: AiUsageSource;
  usageMetadata: Record<string, unknown>;
};

const promptVersion = "sabaiya-whatsapp-agent-v2";
const GEMINI_25_FLASH_INPUT_USD_PER_MILLION = 0.3;
const GEMINI_25_FLASH_OUTPUT_USD_PER_MILLION = 2.5;

type OpenRouterUsageSummary = Pick<
  DraftReplyResult,
  | "providerGenerationId"
  | "promptTokens"
  | "completionTokens"
  | "totalTokens"
  | "reasoningTokens"
  | "cachedTokens"
  | "cacheWriteTokens"
  | "aiCostCredits"
  | "aiCostUsd"
  | "usageSource"
  | "usageMetadata"
>;

const fallbackUsage: OpenRouterUsageSummary = {
  promptTokens: 0,
  completionTokens: 0,
  totalTokens: 0,
  reasoningTokens: 0,
  cachedTokens: 0,
  cacheWriteTokens: 0,
  aiCostCredits: 0,
  aiCostUsd: 0,
  usageSource: "fallback",
  usageMetadata: {}
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function numberFrom(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
}

function positiveInteger(value: unknown): number {
  return Math.max(0, Math.floor(numberFrom(value)));
}

function estimateUsdCost(model: string, promptTokens: number, completionTokens: number): number {
  if (!/google\/gemini-2\.5-flash/i.test(model)) {
    return 0;
  }

  return (
    (promptTokens / 1_000_000) * GEMINI_25_FLASH_INPUT_USD_PER_MILLION +
    (completionTokens / 1_000_000) * GEMINI_25_FLASH_OUTPUT_USD_PER_MILLION
  );
}

export function normalizeOpenRouterUsage(responseBody: unknown, model: string): OpenRouterUsageSummary {
  if (!isRecord(responseBody)) {
    return { ...fallbackUsage, usageSource: "none" };
  }

  const usage = isRecord(responseBody.usage) ? responseBody.usage : undefined;
  if (!usage) {
    return {
      ...fallbackUsage,
      providerGenerationId: typeof responseBody.id === "string" ? responseBody.id : undefined,
      usageSource: "none"
    };
  }

  const completionDetails = isRecord(usage.completion_tokens_details) ? usage.completion_tokens_details : {};
  const promptDetails = isRecord(usage.prompt_tokens_details) ? usage.prompt_tokens_details : {};
  const promptTokens = positiveInteger(usage.prompt_tokens);
  const completionTokens = positiveInteger(usage.completion_tokens);
  const totalTokens = positiveInteger(usage.total_tokens) || promptTokens + completionTokens;
  const hasProviderCost = Object.prototype.hasOwnProperty.call(usage, "cost");
  const providerCost = Math.max(0, numberFrom(usage.cost));
  const estimatedCost = estimateUsdCost(model, promptTokens, completionTokens);
  const usageSource: AiUsageSource = hasProviderCost ? "openrouter_usage" : estimatedCost > 0 ? "price_estimate" : "openrouter_usage";

  return {
    providerGenerationId: typeof responseBody.id === "string" ? responseBody.id : undefined,
    promptTokens,
    completionTokens,
    totalTokens,
    reasoningTokens: positiveInteger(completionDetails.reasoning_tokens),
    cachedTokens: positiveInteger(promptDetails.cached_tokens),
    cacheWriteTokens: positiveInteger(promptDetails.cache_write_tokens),
    aiCostCredits: providerCost,
    aiCostUsd: hasProviderCost ? providerCost : estimatedCost,
    usageSource,
    usageMetadata: {
      usage,
      model,
      cost_basis: hasProviderCost ? "openrouter_usage.cost" : estimatedCost > 0 ? "gemini-2.5-flash-list-price-estimate" : "usage-without-cost"
    }
  };
}

function sanitizeReply(raw: string): string {
  const cleaned = raw
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/#+\s/g, "")
    .replace(/^[-•]\s/gm, "")
    .replace(/\r\n/g, " ")
    .replace(/\n/g, " ")
    .replace(/\r/g, " ")
    .replace(/\t/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (!cleaned) {
    return "Thanks for reaching out to the demo agency. What kind of website, automation, or business system are you looking to build?";
  }

  return cleaned.length > 990 ? `${cleaned.slice(0, 987)}...` : cleaned;
}

function fallbackDraft(input: DraftReplyInput): string {
  const latest = [...input.messages].reverse().find((message) => message.direction === "inbound");
  const name = input.contact.displayName || input.contact.profileName || "there";
  const knownNeed = input.contact.serviceInterest || input.contact.painPoint || input.contact.businessType;
  if (knownNeed) {
    return `Hi ${name}, I have your context around ${knownNeed}. Could you share the main outcome you want from this so I can guide the next step clearly?`;
  }

  if (latest?.body && /\b(price|pricing|cost|quote|call|demo|consultation)\b/i.test(latest.body)) {
    return `Hi ${name}, final pricing depends on scope, but the demo agency can guide you after understanding the business and requirement. Could you share your preferred call slot?`;
  }

  return `Hi ${name}, thanks for reaching out to the demo agency. What kind of website, automation, or business system are you looking to build?`;
}

export async function draftReply(input: DraftReplyInput): Promise<DraftReplyResult> {
  const started = Date.now();
  const env = getServerEnv();
  const apiKey = getOpenRouterKey();

  const useFaq = env.FAQ_DRAFT_MODE ? env.FAQ_DRAFT_MODE === "on" : getOperationalMode().dataMode === "mock";
  const question = input.messages.filter(message => message.direction === "inbound").at(-1)?.body ?? "";
  const faq = useFaq ? await findFaq(question) : null;
  const evidence = faq?.evidence;
  const retrieval = faq ? { articleId: evidence?.id ?? null, retrievalAttempts: faq.attempts } : {};

  if (!apiKey || (faq && !evidence)) {
    const text = faq ? evidence?.answer ?? "A team member will need to check that question and follow up." : fallbackDraft(input);
    return {
      outputText: text, model: faq ? "local-faq" : env.AI_MODEL,
      promptVersion, latencyMs: Date.now() - started, usedFallback: true,
      reviewOnly: Boolean(faq), ...fallbackUsage, usageMetadata: retrieval
    };
  }

  const recentMessages = input.messages.slice(-10).map((message) => ({
    direction: message.direction,
    sender: message.senderType,
    body: message.body,
    at: message.createdAt
  }));

  const leadProfile = {
    name: input.contact.displayName,
    phoneKnown: Boolean(input.contact.phoneE164),
    city: input.contact.city,
    source: input.contact.source,
    leadOrigin: input.contact.leadOrigin,
    leadStage: input.contact.leadStage,
    leadScore: input.contact.leadScore,
    businessName: input.contact.businessName,
    businessType: input.contact.businessType,
    painPoint: input.contact.painPoint,
    serviceInterest: input.contact.serviceInterest,
    urgency: input.contact.urgency,
    email: input.contact.email,
    preferredContact: input.contact.preferredContact,
    preferredCallSlot: input.contact.preferredCallSlot,
    handoffStatus: input.contact.handoffStatus,
    conversationSummary: input.contact.conversationSummary,
    optedOut: input.contact.optedOut
  };

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
      "X-Title": "Sabai WhatsApp CRM"
    },
    body: JSON.stringify({
      model: env.AI_MODEL,
      messages: [
        {
          role: "system",
          content:
            "You are the demo agency's WhatsApp AI assistant. the demo agency helps businesses build AI-powered websites, landing pages, business websites, e-commerce stores, custom digital systems, AI chatbots, workflow automation, AI agents, CRM/lead systems, and internal tools.\n\nMain objective: understand the user's business, explain relevant the demo agency website/system/AI options in simple language, answer common questions, and qualify serious leads for a human discovery call.\n\nWhatsApp rules: this is WhatsApp only, so the phone number is already known. Do not ask for WhatsApp again unless the user wants to share a different number. Ask for name and preferred call slot only when they are ready for human follow-up.\n\nDo not behave like a quotation bot. Never give a final quote, exact scope, guarantee, legal/compliance promise, or guaranteed timeline in chat. If asked about pricing, offer a discovery call so a team member can scope the work.\n\nReply rules: plain text only, one message, 1 to 3 short sentences, no markdown, no headings, no bullet lists, no form-style reply, at most one question. Use the lead profile and recent messages as memory; never ask for details already known. If the user says yes after being asked whether they want to know more, continue explaining instead of asking for handoff details. If the user says stop, unsubscribe, not interested, no thanks, or do not message, do not sell.\n\nAI safety: identify as an assistant when relevant, do not pretend to be human, do not invent pricing, availability, guarantees, legal claims, medical claims, financial claims, production facts, integrations, policies, or case studies. Escalate uncertainty to the team."
        },
        ...(evidence ? [{ role: "system", content: "Use only this approved FAQ to answer the question. Ask for human review if the FAQ cannot answer it. Approved article: " + evidence.answer }] : []),
        {
          role: "user",
          content: JSON.stringify({
            contact: leadProfile,
            conversation: {
              aiMode: input.conversation.aiMode,
              humanTakeover: input.conversation.humanTakeover,
              priority: input.conversation.priority
            },
            recentMessages,
            notes: input.notes.map((note) => note.body)
          })
        }
      ]
    })
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error?.message || "OpenRouter draft generation failed.");
  }

  const usage = normalizeOpenRouterUsage(data, env.AI_MODEL);
  return {
    outputText: sanitizeReply(data.choices?.[0]?.message?.content || fallbackDraft(input)),
    model: env.AI_MODEL,
    promptVersion,
    latencyMs: Date.now() - started,
    usedFallback: false,
    reviewOnly: Boolean(faq),
    ...usage, usageMetadata: { ...usage.usageMetadata, ...retrieval }
  };
}
