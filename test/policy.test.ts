import { describe, expect, it } from "vitest";
import {
  detectAiStopIntent,
  detectOptOut,
  evaluateAiReply,
  evaluateGlobalChatbot,
  evaluateCampaignLaunch,
  evaluateFreeformSend,
  evaluateTemplateSend,
  getTemplateOperationalChecks,
  serviceWindowExpiresAt
} from "@/lib/policy/whatsapp";
import type { Campaign, Contact, Conversation, Template } from "@/lib/types";

function contact(overrides: Partial<Contact> = {}): Contact {
  const lastUserMessageAt = new Date("2026-06-16T10:00:00.000Z").toISOString();
  return {
    id: "contact",
    waId: "12025550199",
    phoneE164: "+12025550199",
    displayName: "Test Customer",
    source: "test",
    handoffStatus: "not_ready",
    leadOrigin: "organic",
    leadStage: "new",
    leadScore: 50,
    optedInMarketing: true,
    optedInUtility: true,
    optedOut: false,
    lastUserMessageAt,
    customerServiceWindowExpiresAt: serviceWindowExpiresAt(lastUserMessageAt),
    createdAt: lastUserMessageAt,
    updatedAt: lastUserMessageAt,
    ...overrides
  };
}

function conversation(overrides: Partial<Conversation> = {}): Conversation {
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
    lastMessagePreview: "hello",
    unreadCount: 1,
    createdAt: "2026-06-16T10:00:00.000Z",
    updatedAt: "2026-06-16T10:00:00.000Z",
    ...overrides
  };
}

function template(overrides: Partial<Template> = {}): Template {
  return {
    id: "template",
    name: "weekly_offer",
    language: "en_US",
    category: "marketing",
    status: "approved",
    body: "Hi {{1}}, Sabaiya has an update for you. Reply STOP to opt out.",
    variablesSchema: ["customer_name"],
    metaTemplateId: "meta-template",
    createdAt: "2026-06-16T10:00:00.000Z",
    updatedAt: "2026-06-16T10:00:00.000Z",
    ...overrides
  };
}

function campaign(overrides: Partial<Campaign> = {}): Campaign {
  return {
    id: "campaign",
    name: "Weekly offer",
    templateId: "template",
    segmentDefinition: "Marketing opt-in, not opted out, interested leads",
    status: "draft",
    createdBy: "usr_owner",
    createdAt: "2026-06-16T10:00:00.000Z",
    updatedAt: "2026-06-16T10:00:00.000Z",
    recipients: 10,
    sent: 0,
    delivered: 0,
    read: 0,
    failed: 0,
    ...overrides
  };
}

describe("WhatsApp policy", () => {
  it("detects common opt-out messages", () => {
    expect(detectOptOut("STOP")).toBe("STOP");
    expect(detectOptOut("please do not message me again")).toBe("please do not message me again");
    expect(detectOptOut("Tell me more")).toBeUndefined();
  });

  it("detects replies that should stop chatbot follow-up without treating them as opt-outs", () => {
    expect(detectAiStopIntent("No thanks, not interested")).toBe("No thanks, not interested");
    expect(detectAiStopIntent("I already booked this elsewhere")).toBe("I already booked this elsewhere");
    expect(detectAiStopIntent("Tell me more")).toBeUndefined();
  });

  it("allows freeform messages inside the 24-hour window", () => {
    const result = evaluateFreeformSend(contact(), new Date("2026-06-16T12:00:00.000Z"));
    expect(result.allowed).toBe(true);
    expect(result.code).toBe("freeform_allowed");
  });

  it("blocks freeform messages outside the 24-hour window", () => {
    const result = evaluateFreeformSend(contact(), new Date("2026-06-17T12:01:00.000Z"));
    expect(result.allowed).toBe(false);
    expect(result.code).toBe("template_required");
  });

  it("blocks sends to opted-out contacts", () => {
    const blocked = contact({ optedOut: true, optOutReason: "STOP" });
    expect(evaluateFreeformSend(blocked).code).toBe("contact_opted_out");
    expect(evaluateTemplateSend(blocked, "marketing").code).toBe("contact_opted_out");
  });

  it("requires marketing opt-in for marketing templates", () => {
    const result = evaluateTemplateSend(contact({ optedInMarketing: false }), "marketing");
    expect(result.allowed).toBe(false);
    expect(result.code).toBe("marketing_opt_in_missing");
  });

  it("blocks AI when human takeover is active", () => {
    const result = evaluateAiReply(conversation({ humanTakeover: true }), contact());
    expect(result.allowed).toBe(false);
    expect(result.decision).toBe("blocked");
  });

  it("blocks automatic AI replies when the global chatbot is inactive", () => {
    const result = evaluateGlobalChatbot({ chatbotActive: false });
    expect(result.allowed).toBe(false);
    expect(result.decision).toBe("blocked");
    expect(result.reason).toContain("inactive");
  });

  it("blocks AI for opted-out contacts", () => {
    const result = evaluateAiReply(conversation(), contact({ optedOut: true, optOutReason: "STOP" }));
    expect(result.allowed).toBe(false);
    expect(result.decision).toBe("blocked");
    expect(result.reason).toContain("opted out");
  });

  it("blocks AI for contacts marked lost or not interested", () => {
    const result = evaluateAiReply(conversation(), contact({ leadStage: "lost" }));
    expect(result.allowed).toBe(false);
    expect(result.decision).toBe("blocked");
    expect(result.reason).toContain("not interested");
  });

  it("ignores resolved conversations", () => {
    const result = evaluateAiReply(conversation({ status: "resolved" }), contact());
    expect(result.allowed).toBe(false);
    expect(result.decision).toBe("ignored");
  });

  it("allows campaign launch when template and segment checks pass", () => {
    const result = evaluateCampaignLaunch(campaign(), template());
    expect(result.allowed).toBe(true);
    expect(result.code).toBe("campaign_launch_allowed");
  });

  it("blocks campaign launch when opted-out exclusion is not documented", () => {
    const result = evaluateCampaignLaunch(campaign({ segmentDefinition: "Marketing opt-in, interested leads" }), template());
    expect(result.allowed).toBe(false);
    expect(result.code).toBe("opt_out_filter_not_documented");
  });

  it("blocks campaign launch for non-approved templates", () => {
    const result = evaluateCampaignLaunch(campaign(), template({ status: "paused" }));
    expect(result.allowed).toBe(false);
    expect(result.code).toBe("template_not_approved");
  });

  it("warns when marketing templates do not show an opt-out path", () => {
    const checks = getTemplateOperationalChecks(template({ body: "Hi {{1}}, Sabaiya has an update for you." }));
    expect(checks.some((check) => check.code === "marketing_opt_out_copy_missing")).toBe(true);
  });
});
