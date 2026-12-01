import type { AppSettings, Campaign, Contact, Conversation, Template } from "@/lib/types";

export const SERVICE_WINDOW_HOURS = 24;

export type WhatsAppPolicySeverity = "pass" | "warning" | "block";

export type WhatsAppPolicyCheck = {
  code: string;
  label: string;
  message: string;
  severity: WhatsAppPolicySeverity;
};

export const officialWhatsAppSafetyLinks = [
  {
    label: "Business Support Home",
    href: "https://business.facebook.com/business-support-home",
    description: "Check WABA violations, restrictions, and appeal status."
  },
  {
    label: "WhatsApp Manager",
    href: "https://business.facebook.com/wa/manage/home",
    description: "Check phone-number quality, messaging limits, and template status."
  },
  {
    label: "WhatsApp Business Messaging Policy",
    href: "https://www.whatsapp.com/legal/business-policy",
    description: "Source of truth for opt-in, opt-out, templates, customer service windows, and restricted categories."
  },
  {
    label: "Platform Policy Enforcement",
    href: "https://developers.facebook.com/docs/whatsapp/overview/policy-enforcement",
    description: "Meta's process for warnings, restrictions, webhooks, and request review steps."
  }
] as const;

export const weeklyWhatsAppHealthChecklist = [
  "Check Business Support Home for WABA warnings, restrictions, account locks, billing problems, and request-review items.",
  "Open WhatsApp Manager and confirm each production phone number has a healthy quality rating before any campaign runs.",
  "Review every active template: approved status, category, language, body, examples, and whether Meta has paused or rejected it.",
  "Pause campaigns if quality is red, a template is paused or rejected, opt-in proof is unclear, or the segment does not exclude opted-out contacts.",
  "Inspect the CRM for opt-outs, failed sends, unanswered bot loops, and conversations needing human takeover.",
  "Run npm run check:whatsapp with production Meta credentials for a read-only phone/template snapshot. It sends no messages."
] as const;

const optOutPatterns = [
  /\bstop\b/i,
  /\bunsubscribe\b/i,
  /\bcancel\b/i,
  /\bdo not message\b/i,
  /\bdon'?t message\b/i,
  /\bplease stop\b/i,
  /\bremove me\b/i,
  /\bopt out\b/i
];

const aiStopPatterns = [
  /\bnot interested\b/i,
  /\bno thanks?\b/i,
  /\bnot now\b/i,
  /\bdon'?t need\b/i,
  /\bdo not need\b/i,
  /\bnot required\b/i,
  /\bnot looking\b/i,
  /\bno requirement\b/i,
  /\balready (bought|booked|done|got|have)\b/i,
  /\bstop bot\b/i,
  /\bno bot\b/i,
  /\bdon'?t reply\b/i,
  /\bdo not reply\b/i
];

export function addHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * 60 * 60 * 1000);
}

export function detectOptOut(text: string): string | undefined {
  const normalized = text.trim();
  const matched = optOutPatterns.find((pattern) => pattern.test(normalized));
  return matched ? normalized : undefined;
}

export function detectAiStopIntent(text: string): string | undefined {
  const normalized = text.trim();
  const matched = aiStopPatterns.find((pattern) => pattern.test(normalized));
  return matched ? normalized : undefined;
}

export function serviceWindowExpiresAt(lastUserMessageAt: string | Date): string {
  const date = typeof lastUserMessageAt === "string" ? new Date(lastUserMessageAt) : lastUserMessageAt;
  return addHours(date, SERVICE_WINDOW_HOURS).toISOString();
}

export function isInsideCustomerServiceWindow(contact: Contact, now = new Date()): boolean {
  if (!contact.customerServiceWindowExpiresAt) {
    return false;
  }

  return new Date(contact.customerServiceWindowExpiresAt).getTime() > now.getTime();
}

export function evaluateFreeformSend(contact: Contact, now = new Date()) {
  if (contact.optedOut) {
    return {
      allowed: false,
      code: "contact_opted_out",
      label: "Contact opted out",
      message: "This contact has opted out. Freeform replies and campaigns are blocked."
    };
  }

  if (!isInsideCustomerServiceWindow(contact, now)) {
    return {
      allowed: false,
      code: "template_required",
      label: "Template required",
      message: "The 24-hour customer service window is closed. Use an approved template."
    };
  }

  return {
    allowed: true,
    code: "freeform_allowed",
    label: "Freeform allowed",
    message: "The contact is inside the 24-hour customer service window."
  };
}

export function evaluateTemplateSend(contact: Contact, purpose: "marketing" | "utility" | "authentication" | "service") {
  if (contact.optedOut) {
    return {
      allowed: false,
      code: "contact_opted_out",
      label: "Contact opted out",
      message: "This contact has opted out. Template sends are blocked."
    };
  }

  if (purpose === "marketing" && !contact.optedInMarketing) {
    return {
      allowed: false,
      code: "marketing_opt_in_missing",
      label: "Marketing opt-in missing",
      message: "Marketing templates require a marketing opt-in."
    };
  }

  if (purpose === "utility" && !contact.optedInUtility) {
    return {
      allowed: false,
      code: "utility_opt_in_missing",
      label: "Utility opt-in missing",
      message: "Utility templates require a utility opt-in."
    };
  }

  return {
    allowed: true,
    code: "template_allowed",
    label: "Template allowed",
    message: "The contact is eligible for this template category."
  };
}

export function evaluateAiReply(conversation: Conversation, contact: Contact, now = new Date()) {
  if (contact.optedOut) {
    return {
      allowed: false,
      decision: "blocked" as const,
      reason: "Contact has opted out. AI must not reply."
    };
  }

  if (contact.leadStage === "lost") {
    return {
      allowed: false,
      decision: "blocked" as const,
      reason: "Contact is marked lost or not interested. AI must not reply."
    };
  }

  if (conversation.status === "resolved" || conversation.status === "spam") {
    return {
      allowed: false,
      decision: "ignored" as const,
      reason: `Conversation is ${conversation.status}. Chatbot should not reply.`
    };
  }

  if (conversation.humanTakeover) {
    return {
      allowed: false,
      decision: "blocked" as const,
      reason: "Human takeover is active."
    };
  }

  if (!conversation.aiEnabled || conversation.aiMode === "off") {
    return {
      allowed: false,
      decision: "ignored" as const,
      reason: "Chatbot is paused for this conversation."
    };
  }

  const sendPolicy = evaluateFreeformSend(contact, now);
  if (conversation.aiMode === "auto" && !sendPolicy.allowed) {
    return {
      allowed: false,
      decision: "blocked" as const,
      reason: sendPolicy.message
    };
  }

  return {
    allowed: true,
    decision: conversation.aiMode === "auto" ? ("sent" as const) : ("drafted" as const),
    reason: conversation.aiMode === "auto" ? "Chatbot reply policy passed." : "Manual AI suggestion mode is active."
  };
}

export function evaluateGlobalChatbot(settings: AppSettings) {
  if (!settings.chatbotActive) {
    return {
      allowed: false,
      decision: "blocked" as const,
      reason: "Global chatbot is inactive. Automatic AI replies are paused."
    };
  }

  return {
    allowed: true,
    decision: "sent" as const,
    reason: "Global chatbot is active."
  };
}

function hasDocumentedOptIn(segmentDefinition: string): boolean {
  return /\b(opt[- ]?in|opted[- ]?in|consent|permission|subscribed)\b/i.test(segmentDefinition);
}

function hasDocumentedOptOutExclusion(segmentDefinition: string): boolean {
  return /\b(not opted out|exclude[sd]? opt[- ]?out|opt[- ]?out excluded|no opt[- ]?outs|not unsubscribed)\b/i.test(segmentDefinition);
}

function templateHasOptOutCopy(template: Template): boolean {
  return /\b(stop|unsubscribe|opt out|opt-out|remove me)\b/i.test(template.body);
}

function templateInvitesEngagement(template: Template): boolean {
  return /\b(reply|tap|confirm|reschedule|book|call|yes|no|stop|help)\b/i.test(template.body);
}

export function getTemplateOperationalChecks(template: Template): WhatsAppPolicyCheck[] {
  const checks: WhatsAppPolicyCheck[] = [];

  checks.push(
    template.status === "approved"
      ? {
          code: "template_approved",
          label: "Approved",
          message: "Meta status is approved in the local template record.",
          severity: "pass"
        }
      : {
          code: "template_not_approved",
          label: "Do not send",
          message: "Only approved templates should be sent. Re-sync from Meta before using this template.",
          severity: template.status === "pending" ? "warning" : "block"
        }
  );

  if (template.category === "marketing" && !templateHasOptOutCopy(template)) {
    checks.push({
      code: "marketing_opt_out_copy_missing",
      label: "Add opt-out copy",
      message: "Marketing templates should make opt-out clear, such as replying STOP.",
      severity: "warning"
    });
  }

  if (!templateInvitesEngagement(template)) {
    checks.push({
      code: "low_engagement_shape",
      label: "Weak reply path",
      message: "Add a clear reply or button action so customers can respond instead of ignoring or reporting the message.",
      severity: "warning"
    });
  }

  if (template.category === "service") {
    checks.push({
      code: "service_template_campaign_mismatch",
      label: "Service only",
      message: "Service replies belong inside the customer service window. Do not use this category for bulk campaigns.",
      severity: "block"
    });
  }

  return checks;
}

export function evaluateCampaignLaunch(campaign: Campaign, template?: Template) {
  const checks: WhatsAppPolicyCheck[] = [];

  if (!template) {
    checks.push({
      code: "template_missing",
      label: "Template missing",
      message: "The campaign template cannot be found. Do not schedule or resume this campaign.",
      severity: "block"
    });
  } else {
    checks.push(
      template.status === "approved"
        ? {
            code: "template_approved",
            label: "Template approved",
            message: "The campaign uses an approved template record.",
            severity: "pass"
          }
        : {
            code: "template_not_approved",
            label: "Template not approved",
            message: "Campaigns can only launch with approved Meta templates.",
            severity: "block"
          }
    );

    if (template.category !== "marketing" && template.category !== "utility") {
      checks.push({
        code: "campaign_template_category_blocked",
        label: "Wrong category",
        message: "Campaigns must use marketing or utility templates. Service and authentication messages need their own flows.",
        severity: "block"
      });
    }
  }

  if (campaign.recipients <= 0) {
    checks.push({
      code: "empty_campaign",
      label: "No recipients",
      message: "Preview and save an eligible recipient list before scheduling or resuming.",
      severity: "block"
    });
  }

  if (!hasDocumentedOptIn(campaign.segmentDefinition)) {
    checks.push({
      code: "opt_in_not_documented",
      label: "Opt-in unclear",
      message: "Because segments are not structured yet, the segment description must explicitly mention opt-in or consent.",
      severity: "block"
    });
  }

  if (!hasDocumentedOptOutExclusion(campaign.segmentDefinition)) {
    checks.push({
      code: "opt_out_filter_not_documented",
      label: "Opt-out filter unclear",
      message: "The segment must explicitly exclude opted-out or unsubscribed contacts before launch.",
      severity: "block"
    });
  }

  const blocked = checks.filter((check) => check.severity === "block");
  const warnings = checks.filter((check) => check.severity === "warning");

  return {
    allowed: blocked.length === 0,
    code: blocked.length ? blocked[0].code : warnings.length ? warnings[0].code : "campaign_launch_allowed",
    label: blocked.length ? "Launch blocked" : warnings.length ? "Review before launch" : "Launch ready",
    message: blocked.length
      ? blocked[0].message
      : warnings.length
        ? warnings[0].message
        : "Campaign launch checks passed for the current template and segment record.",
    checks
  };
}
