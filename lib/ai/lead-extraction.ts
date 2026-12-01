import { z } from "zod";
import { getOpenRouterKey, getServerEnv } from "@/lib/env/server";
import { detectAiStopIntent, detectOptOut } from "@/lib/policy/whatsapp";
import type { Contact, ConversationBundle, HandoffStatus, LeadStage } from "@/lib/types";

const promptVersion = "sabaiya-lead-extractor-v1";

const leadStageSchema = z.enum(["new", "qualified", "interested", "booked", "won", "lost"]);
const handoffStatusSchema = z.enum(["not_ready", "needs_contact", "ready", "notified"]);

const extractionSchema = z.object({
  name: z.string().nullable().optional(),
  business_name: z.string().nullable().optional(),
  business_type: z.string().nullable().optional(),
  pain_point: z.string().nullable().optional(),
  service_interest: z.string().nullable().optional(),
  urgency: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  preferred_contact: z.string().nullable().optional(),
  preferred_call_slot: z.string().nullable().optional(),
  lead_stage: leadStageSchema.optional(),
  lead_score: z.number().min(0).max(100).optional(),
  handoff_status: handoffStatusSchema.optional(),
  handoff_reason: z.string().nullable().optional(),
  conversation_summary: z.string().nullable().optional(),
  opted_out: z.boolean().optional(),
  human_takeover_recommended: z.boolean().optional(),
  should_notify_team: z.boolean().optional(),
  notification_reason: z.string().nullable().optional()
});

type ExtractedLead = z.infer<typeof extractionSchema>;

export type LeadExtractionInput = {
  bundle: ConversationBundle;
  assistantReply: string;
};

export type LeadExtractionResult = {
  update: Partial<Contact>;
  shouldEscalate: boolean;
  escalationReason?: string;
  extracted: ExtractedLead;
  model: string;
  promptVersion: string;
  latencyMs: number;
  usedFallback: boolean;
};

const emptyExtraction: ExtractedLead = {};

function latestInbound(bundle: ConversationBundle) {
  return [...bundle.messages].reverse().find((message) => message.direction === "inbound");
}

function clean(value: unknown): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  const text = String(value).trim();
  if (!text || text.toLowerCase() === "null" || text.toLowerCase() === "unknown") {
    return undefined;
  }
  return text.slice(0, 500);
}

function detectEmail(text: string) {
  return text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0];
}

function detectCallSlot(text: string) {
  const pattern =
    /\b(today|tomorrow|tonight|morning|afternoon|evening|monday|tuesday|wednesday|thursday|friday|saturday|sunday|after\s+\d{1,2}|before\s+\d{1,2}|around\s+\d{1,2}|at\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?|anytime\s+\w+|next\s+\w+)\b[^.?!]*/i;
  return clean(text.match(pattern)?.[0]);
}

function detectBusinessType(text: string) {
  const options: Array<[RegExp, string]> = [
    [/\b(clinic|doctor|dentist|hospital|patient|appointment)\b/i, "Clinic/healthcare"],
    [/\b(e-?commerce|online store|shopify|product catalog|products)\b/i, "E-commerce"],
    [/\b(restaurant|cafe|cloud kitchen|bakery|food)\b/i, "Food business"],
    [/\b(real estate|property|broker|builder)\b/i, "Real estate"],
    [/\b(coaching|course|institute|school|classes|education)\b/i, "Education/coaching"],
    [/\b(salon|spa|beauty|makeup)\b/i, "Salon/beauty"],
    [/\b(gym|fitness|trainer|yoga)\b/i, "Fitness"],
    [/\b(interior|architect|design studio)\b/i, "Interior/design"],
    [/\b(agency|consulting|service business)\b/i, "Service business"],
    [/\b(kirana|retail|store|shop)\b/i, "Retail"]
  ];
  return options.find(([pattern]) => pattern.test(text))?.[1];
}

function detectServiceInterest(text: string) {
  if (/\b(e-?commerce|online store|catalog|checkout|shopify)\b/i.test(text)) {
    return "E-commerce store";
  }
  if (/\b(landing page|lead page|sales page)\b/i.test(text)) {
    return "Landing page";
  }
  if (/\b(website|site|web page|portfolio)\b/i.test(text)) {
    return "Business website";
  }
  if (/\b(crm|dashboard|management tool|internal tool|admin panel)\b/i.test(text)) {
    return "Custom CRM/internal tool";
  }
  if (/\b(chatbot|ai agent|automation|workflow|whatsapp bot|reminder)\b/i.test(text)) {
    return "AI chatbot/automation";
  }
  return undefined;
}

function hasHumanIntent(text: string) {
  return /\b(call|demo|consultation|pricing|price|cost|proposal|quote|talk to someone|speak to someone|human|team|meeting|google meet)\b/i.test(
    text
  );
}

function shouldKeepExistingStage(current: LeadStage, next?: LeadStage): LeadStage | undefined {
  if (!next) {
    return undefined;
  }
  const rank: Record<LeadStage, number> = {
    new: 0,
    interested: 1,
    qualified: 2,
    booked: 3,
    won: 4,
    lost: 5
  };
  return rank[next] >= rank[current] ? next : undefined;
}

function fallbackExtract(input: LeadExtractionInput): ExtractedLead {
  const { bundle, assistantReply } = input;
  const inbound = latestInbound(bundle);
  const text = inbound?.body || "";
  const combined = `${text}\n${assistantReply}`;
  const serviceInterest = detectServiceInterest(combined);
  const businessType = detectBusinessType(combined);
  const email = detectEmail(text);
  const preferredCallSlot = detectCallSlot(text);
  const optOut = Boolean(detectOptOut(text) || detectAiStopIntent(text));
  const followUpIntent = hasHumanIntent(combined);

  const hasKnownBusiness = Boolean(bundle.contact.businessName || bundle.contact.businessType || bundle.contact.painPoint || bundle.contact.serviceInterest);
  const hasBusinessContext = Boolean(hasKnownBusiness || businessType || serviceInterest);
  const hasContact = Boolean(bundle.contact.phoneE164 || bundle.contact.email || email);
  const hasCallSlot = Boolean(bundle.contact.preferredCallSlot || preferredCallSlot);

  let handoffStatus: HandoffStatus | undefined;
  let leadStage: LeadStage | undefined;
  let leadScore: number | undefined;

  if (optOut) {
    handoffStatus = "not_ready";
    leadStage = "lost";
    leadScore = 10;
  } else if (hasBusinessContext && hasContact && hasCallSlot && followUpIntent) {
    handoffStatus = "ready";
    leadStage = "qualified";
    leadScore = Math.max(bundle.contact.leadScore, 78);
  } else if (followUpIntent && (!hasBusinessContext || !hasCallSlot)) {
    handoffStatus = "needs_contact";
    leadStage = hasBusinessContext ? "qualified" : "interested";
    leadScore = Math.max(bundle.contact.leadScore, hasBusinessContext ? 68 : 55);
  } else if (hasBusinessContext) {
    handoffStatus = bundle.contact.handoffStatus || "not_ready";
    leadStage = bundle.contact.leadStage === "new" ? "interested" : bundle.contact.leadStage;
    leadScore = Math.max(bundle.contact.leadScore, 55);
  }

  const summaryParts = [
    clean(bundle.contact.conversationSummary),
    businessType ? `Business type: ${businessType}.` : undefined,
    serviceInterest ? `Interest: ${serviceInterest}.` : undefined,
    preferredCallSlot ? `Preferred call slot: ${preferredCallSlot}.` : undefined,
    text ? `Latest: ${text}` : undefined
  ].filter(Boolean);

  return {
    business_type: businessType,
    pain_point: serviceInterest && text ? text.slice(0, 220) : undefined,
    service_interest: serviceInterest,
    email,
    preferred_contact: "WhatsApp",
    preferred_call_slot: preferredCallSlot,
    lead_stage: leadStage,
    lead_score: leadScore,
    handoff_status: handoffStatus,
    handoff_reason:
      handoffStatus === "ready"
        ? "Lead has business context, WhatsApp contact, and preferred call slot."
        : handoffStatus === "needs_contact"
          ? "User showed follow-up intent but more qualification details are needed."
          : undefined,
    conversation_summary: summaryParts.join(" ").slice(0, 400) || undefined,
    opted_out: optOut,
    human_takeover_recommended: handoffStatus === "ready",
    should_notify_team: handoffStatus === "ready",
    notification_reason: handoffStatus === "ready" ? "Qualified WhatsApp lead is ready for human follow-up." : undefined
  };
}

function buildUpdate(bundle: ConversationBundle, extracted: ExtractedLead) {
  const now = new Date().toISOString();
  const current = bundle.contact;
  const update: Partial<Contact> = {};

  const displayName = clean(extracted.name);
  if (displayName && current.displayName === current.phoneE164) {
    update.displayName = displayName;
  }

  const directFields: Array<[keyof Contact, unknown]> = [
    ["businessName", extracted.business_name],
    ["businessType", extracted.business_type],
    ["painPoint", extracted.pain_point],
    ["serviceInterest", extracted.service_interest],
    ["urgency", extracted.urgency],
    ["email", extracted.email],
    ["preferredContact", extracted.preferred_contact || "WhatsApp"],
    ["preferredCallSlot", extracted.preferred_call_slot],
    ["conversationSummary", extracted.conversation_summary],
    ["handoffReason", extracted.handoff_reason || extracted.notification_reason],
    ["teamNotificationReason", extracted.notification_reason]
  ];

  for (const [field, value] of directFields) {
    const next = clean(value);
    if (next) {
      update[field] = next as never;
    }
  }

  if (update.conversationSummary) {
    update.conversationSummaryUpdatedAt = now;
  }

  const nextStage = shouldKeepExistingStage(current.leadStage, extracted.lead_stage);
  if (nextStage) {
    update.leadStage = nextStage;
  }

  if (typeof extracted.lead_score === "number") {
    update.leadScore = Math.max(current.leadScore, Math.round(extracted.lead_score));
    if (extracted.lead_stage === "lost" || extracted.opted_out) {
      update.leadScore = Math.min(update.leadScore, 10);
    }
  }

  if (extracted.handoff_status) {
    update.handoffStatus = extracted.handoff_status;
  }

  if (extracted.opted_out) {
    update.optedOut = true;
    update.optOutReason = latestInbound(bundle)?.body || "User requested opt-out.";
    update.optedInMarketing = false;
    update.optedInUtility = false;
    update.leadStage = "lost";
    update.handoffStatus = "not_ready";
  }

  if ((update.leadStage === "qualified" || update.handoffStatus === "ready") && !current.qualifiedAt) {
    update.qualifiedAt = now;
  }

  if (!current.leadOrigin) {
    update.leadOrigin = current.source?.toLowerCase().includes("ad") ? "ads" : "organic";
  }

  const shouldEscalate = Boolean(extracted.should_notify_team || extracted.human_takeover_recommended || extracted.handoff_status === "ready");
  const escalationReason =
    clean(extracted.notification_reason) ||
    clean(extracted.handoff_reason) ||
    (shouldEscalate ? "Qualified WhatsApp lead is ready for human follow-up." : undefined);

  return { update, shouldEscalate, escalationReason };
}

function safeParseJson(raw: string): ExtractedLead {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) {
    return emptyExtraction;
  }

  try {
    return extractionSchema.parse(JSON.parse(match[0]));
  } catch {
    return emptyExtraction;
  }
}

function buildPrompt(input: LeadExtractionInput) {
  const { bundle, assistantReply } = input;
  return JSON.stringify({
    channel: "whatsapp",
    latest_user_message: latestInbound(bundle)?.body || "",
    assistant_reply: assistantReply,
    contact: {
      phone_known: Boolean(bundle.contact.phoneE164),
      name: bundle.contact.displayName,
      business_name: bundle.contact.businessName,
      business_type: bundle.contact.businessType,
      pain_point: bundle.contact.painPoint,
      service_interest: bundle.contact.serviceInterest,
      urgency: bundle.contact.urgency,
      email: bundle.contact.email,
      preferred_contact: bundle.contact.preferredContact,
      preferred_call_slot: bundle.contact.preferredCallSlot,
      lead_stage: bundle.contact.leadStage,
      lead_score: bundle.contact.leadScore,
      handoff_status: bundle.contact.handoffStatus,
      conversation_summary: bundle.contact.conversationSummary,
      opted_out: bundle.contact.optedOut
    },
    recent_messages: bundle.messages.slice(-12).map((message) => ({
      direction: message.direction,
      sender: message.senderType,
      body: message.body,
      at: message.createdAt
    })),
    notes: bundle.notes.slice(-5).map((note) => note.body)
  });
}

async function modelExtract(input: LeadExtractionInput, apiKey: string) {
  const env = getServerEnv();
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
            "Extract CRM lead fields from a WhatsApp conversation for the demo agency. Return only valid JSON. Do not invent missing details. Current lead_stage values are new, interested, qualified, booked, won, lost. Handoff needs business/need plus known WhatsApp or email plus preferred call slot. WhatsApp phone is already known. If the user says stop, unsubscribe, not interested, no thanks, or do not message, mark opted_out true, lead_stage lost, handoff_status not_ready."
        },
        {
          role: "user",
          content: buildPrompt(input)
        }
      ],
      response_format: { type: "json_object" },
      temperature: 0.1,
      max_tokens: 500
    })
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error?.message || "OpenRouter lead extraction failed.");
  }

  return safeParseJson(data.choices?.[0]?.message?.content || "{}");
}

export async function extractLeadUpdate(input: LeadExtractionInput): Promise<LeadExtractionResult> {
  const started = Date.now();
  const env = getServerEnv();
  const apiKey = getOpenRouterKey();
  let extracted: ExtractedLead;
  let usedFallback = false;

  if (!apiKey) {
    extracted = fallbackExtract(input);
    usedFallback = true;
  } else {
    try {
      extracted = await modelExtract(input, apiKey);
      if (!Object.keys(extracted).length) {
        extracted = fallbackExtract(input);
        usedFallback = true;
      }
    } catch {
      extracted = fallbackExtract(input);
      usedFallback = true;
    }
  }

  const { update, shouldEscalate, escalationReason } = buildUpdate(input.bundle, extracted);

  return {
    update,
    shouldEscalate,
    escalationReason,
    extracted,
    model: env.AI_MODEL,
    promptVersion,
    latencyMs: Date.now() - started,
    usedFallback
  };
}
