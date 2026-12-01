import { serviceWindowExpiresAt } from "@/lib/policy/whatsapp";
import type {
  AiRun,
  AppSettings,
  AuditLog,
  Campaign,
  Contact,
  Conversation,
  ConversationAiUsage,
  ConversationBundle,
  ConversationStatus,
  LeadStage,
  Message,
  MessageStatusEvent,
  Note,
  Template,
  User
} from "@/lib/types";
import type { ParsedInboundMessage, ParsedStatusEvent } from "@/lib/whatsapp/webhook";

type MockStore = {
  users: User[];
  contacts: Contact[];
  conversations: Conversation[];
  messages: Message[];
  messageStatusEvents: MessageStatusEvent[];
  templates: Template[];
  campaigns: Campaign[];
  notes: Note[];
  aiRuns: AiRun[];
  auditLogs: AuditLog[];
  appSettings: AppSettings;
};

declare global {
  var sabaiyaMockStore: MockStore | undefined;
}

function isoMinutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60 * 1000).toISOString();
}

function isoHoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

function emptyAiUsage(): ConversationAiUsage {
  return {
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
  };
}

function aggregateAiUsage(aiRuns: AiRun[]): ConversationAiUsage {
  return aiRuns.reduce<ConversationAiUsage>((total, run) => ({
    runCount: total.runCount + 1,
    providerCostRunCount: total.providerCostRunCount + (run.usageSource === "openrouter_usage" ? 1 : 0),
    estimatedCostRunCount: total.estimatedCostRunCount + (run.usageSource === "price_estimate" ? 1 : 0),
    fallbackRunCount: total.fallbackRunCount + (run.usageSource === "fallback" || run.usageSource === "none" ? 1 : 0),
    promptTokens: total.promptTokens + (run.promptTokens ?? 0),
    completionTokens: total.completionTokens + (run.completionTokens ?? 0),
    totalTokens: total.totalTokens + (run.totalTokens ?? 0),
    reasoningTokens: total.reasoningTokens + (run.reasoningTokens ?? 0),
    cachedTokens: total.cachedTokens + (run.cachedTokens ?? 0),
    cacheWriteTokens: total.cacheWriteTokens + (run.cacheWriteTokens ?? 0),
    costCredits: total.costCredits + (run.aiCostCredits ?? 0),
    costUsd: total.costUsd + (run.aiCostUsd ?? 0)
  }), emptyAiUsage());
}

function createSeedStore(): MockStore {
  const now = new Date().toISOString();
  const users: User[] = [{ id: "usr_demo", name: "Demo Owner", email: "owner@example.invalid", role: "owner" }];
  return {
    users, contacts: [], conversations: [], messages: [], messageStatusEvents: [], templates: [], campaigns: [],
    notes: [], aiRuns: [], auditLogs: [], appSettings: { chatbotActive: true, createdAt: now, updatedAt: now }
  };
}
export function getStore(): MockStore {
  if (!globalThis.sabaiyaMockStore) {
    globalThis.sabaiyaMockStore = createSeedStore();
    ingestInboundMessage({ whatsappMessageId: "fictional-intro", waId: "12025550123",
      phoneE164: "+12025550123", profileName: "Sample Shopper", timestamp: new Date().toISOString(),
      messageType: "text", body: "Can you help me book a product demo?", rawPayload: {} });
  }
  return globalThis.sabaiyaMockStore;
}

export function getUsers() {
  return getStore().users;
}

export function getAppSettings() {
  return getStore().appSettings;
}

export function updateAppSettings(patch: Partial<AppSettings>) {
  const store = getStore();
  store.appSettings = {
    ...store.appSettings,
    ...patch,
    updatedAt: new Date().toISOString()
  };
  return store.appSettings;
}

export function getTemplates() {
  return getStore().templates;
}

export function getCampaigns() {
  return getStore().campaigns;
}

export function getContacts() {
  return getStore().contacts;
}

export function getConversationBundles(): ConversationBundle[] {
  const store = getStore();
  return store.conversations
    .map((conversation) => {
      const contact = store.contacts.find((item) => item.id === conversation.contactId);
      if (!contact) {
        return undefined;
      }

      return {
        conversation,
        contact,
        assignedUser: store.users.find((user) => user.id === conversation.assignedUserId),
        messages: store.messages
          .filter((message) => message.conversationId === conversation.id)
          .sort((left, right) => left.createdAt.localeCompare(right.createdAt)),
        notes: store.notes.filter((note) => note.conversationId === conversation.id),
        aiUsage: aggregateAiUsage(store.aiRuns.filter((run) => run.conversationId === conversation.id))
      };
    })
    .filter(Boolean)
    .sort((left, right) => right!.conversation.lastMessageAt.localeCompare(left!.conversation.lastMessageAt)) as ConversationBundle[];
}

export function getConversationBundle(id: string): ConversationBundle | undefined {
  return getConversationBundles().find((bundle) => bundle.conversation.id === id);
}

export function updateConversation(
  id: string,
  patch: Partial<Pick<Conversation, "status" | "assignedUserId" | "aiEnabled" | "aiMode" | "humanTakeover" | "priority" | "unreadCount">>
) {
  const store = getStore();
  const conversation = store.conversations.find((item) => item.id === id);
  if (!conversation) {
    return undefined;
  }

  Object.assign(conversation, patch, { updatedAt: new Date().toISOString() });
  store.auditLogs.push({
    id: `audit_${crypto.randomUUID()}`,
    actorType: "user",
    actorUserId: "usr_owner",
    action: "conversation_updated",
    entityType: "conversation",
    entityId: id,
    metadata: patch,
    createdAt: new Date().toISOString()
  });
  return getConversationBundle(id);
}

export function updateContact(
  id: string,
  patch: Partial<Contact>
) {
  const store = getStore();
  const contact = store.contacts.find((item) => item.id === id);
  if (!contact) {
    return undefined;
  }

  Object.assign(contact, patch, { updatedAt: new Date().toISOString() });
  return contact;
}

export function addNote(conversationId: string, body: string) {
  const bundle = getConversationBundle(conversationId);
  if (!bundle) {
    return undefined;
  }

  const note: Note = {
    id: `note_${crypto.randomUUID()}`,
    contactId: bundle.contact.id,
    conversationId,
    userId: "usr_owner",
    body,
    createdAt: new Date().toISOString()
  };
  getStore().notes.push(note);
  return note;
}

export function addOutboundMessage(input: {
  conversationId: string;
  body: string;
  senderType: "human" | "ai" | "campaign";
  whatsappMessageId?: string;
  templateName?: string;
  templateLanguage?: string;
  templateVariables?: Record<string, string>;
}) {
  const store = getStore();
  const bundle = getConversationBundle(input.conversationId);
  if (!bundle) {
    return undefined;
  }

  const now = new Date().toISOString();
  const message: Message = {
    id: `msg_${crypto.randomUUID()}`,
    conversationId: input.conversationId,
    contactId: bundle.contact.id,
    channel: "whatsapp",
    direction: "outbound",
    senderType: input.senderType,
    senderUserId: input.senderType === "human" ? "usr_owner" : undefined,
    whatsappMessageId: input.whatsappMessageId,
    messageType: input.templateName ? "template" : "text",
    body: input.body,
    templateName: input.templateName,
    templateLanguage: input.templateLanguage,
    templateVariables: input.templateVariables,
    status: "sent",
    createdAt: now,
    sentAt: now
  };

  store.messages.push(message);
  bundle.contact.lastBusinessMessageAt = now;
  bundle.contact.updatedAt = now;
  bundle.conversation.lastMessageAt = now;
  bundle.conversation.lastMessagePreview = input.body;
  bundle.conversation.updatedAt = now;
  store.auditLogs.push({
    id: `audit_${crypto.randomUUID()}`,
    actorType: input.senderType === "ai" ? "ai" : "user",
    actorUserId: input.senderType === "human" ? "usr_owner" : undefined,
    action: input.templateName ? "template_message_sent" : "freeform_message_sent",
    entityType: "message",
    entityId: message.id,
    metadata: { mock: true, senderType: input.senderType },
    createdAt: now
  });

  return message;
}

export function ingestInboundMessage(parsed: ParsedInboundMessage) {
  const store = getStore();
  const existing = store.messages.find((message) => message.whatsappMessageId === parsed.whatsappMessageId);
  if (existing) {
    return { message: existing, deduped: true };
  }

  const now = new Date().toISOString();
  let contact = store.contacts.find((item) => item.waId === parsed.waId);
  if (!contact) {
    contact = {
      id: `con_${crypto.randomUUID()}`,
      waId: parsed.waId,
      phoneE164: parsed.phoneE164,
      displayName: parsed.profileName || parsed.phoneE164,
      profileName: parsed.profileName,
      source: "WhatsApp inbound",
      handoffStatus: "not_ready",
      leadOrigin: "organic",
      leadStage: parsed.aiStopReason ? "lost" : "new",
      leadScore: parsed.aiStopReason ? 10 : 30,
      optedInMarketing: false,
      optedInUtility: true,
      optedOut: false,
      createdAt: now,
      updatedAt: now
    };
    store.contacts.push(contact);
  }

  contact.lastUserMessageAt = parsed.timestamp;
  contact.customerServiceWindowExpiresAt = serviceWindowExpiresAt(parsed.timestamp);
  contact.updatedAt = now;
  if (parsed.optOutReason) {
    contact.optedOut = true;
    contact.optOutReason = parsed.optOutReason;
    contact.optedInMarketing = false;
    contact.optedInUtility = false;
  }
  if (parsed.aiStopReason) {
    contact.leadStage = "lost";
    contact.leadScore = Math.min(contact.leadScore, 10);
  }

  let conversation = store.conversations.find((item) => item.contactId === contact.id && item.channel === "whatsapp");
  if (!conversation) {
    conversation = {
      id: `cvs_${crypto.randomUUID()}`,
      contactId: contact.id,
      channel: "whatsapp",
      status: "open",
      aiEnabled: !parsed.optOutReason && !parsed.aiStopReason,
      aiMode: parsed.optOutReason || parsed.aiStopReason ? "off" : "auto",
      humanTakeover: false,
      priority: "normal",
      lastMessageAt: parsed.timestamp,
      lastMessagePreview: parsed.body,
      unreadCount: 1,
      createdAt: now,
      updatedAt: now
    };
    store.conversations.push(conversation);
  } else {
    conversation.lastMessageAt = parsed.timestamp;
    conversation.lastMessagePreview = parsed.body;
    conversation.unreadCount += 1;
    conversation.status = conversation.status === "resolved" ? "open" : conversation.status;
    if (parsed.optOutReason || parsed.aiStopReason) {
      conversation.aiEnabled = false;
      conversation.aiMode = "off";
    }
    conversation.updatedAt = now;
  }

  const message: Message = {
    id: `msg_${crypto.randomUUID()}`,
    conversationId: conversation.id,
    contactId: contact.id,
    channel: "whatsapp",
    direction: "inbound",
    senderType: "customer",
    whatsappMessageId: parsed.whatsappMessageId,
    messageType: parsed.messageType,
    body: parsed.body,
    status: "received",
    rawPayload: parsed.rawPayload,
    createdAt: parsed.timestamp
  };

  store.messages.push(message);
  store.auditLogs.push({
    id: `audit_${crypto.randomUUID()}`,
    actorType: "webhook",
    action: parsed.optOutReason ? "inbound_opt_out_received" : parsed.aiStopReason ? "inbound_ai_stop_received" : "inbound_message_received",
    entityType: "message",
    entityId: message.id,
    metadata: { whatsappMessageId: parsed.whatsappMessageId, optOutReason: parsed.optOutReason, aiStopReason: parsed.aiStopReason },
    createdAt: now
  });

  return { message, deduped: false };
}

export function ingestStatusEvent(parsed: ParsedStatusEvent) {
  const store = getStore();
  const matchingMessage = store.messages.find((message) => message.whatsappMessageId === parsed.whatsappMessageId);
  const now = new Date().toISOString();
  const event: MessageStatusEvent = {
    id: `mse_${crypto.randomUUID()}`,
    messageId: matchingMessage?.id,
    whatsappMessageId: parsed.whatsappMessageId,
    status: parsed.status,
    timestamp: parsed.timestamp,
    pricingCategory: parsed.pricingCategory,
    conversationIdFromMeta: parsed.conversationIdFromMeta,
    rawPayload: parsed.rawPayload,
    createdAt: now
  };

  store.messageStatusEvents.push(event);
  if (matchingMessage) {
    if (parsed.status === "delivered") {
      matchingMessage.status = "delivered";
      matchingMessage.deliveredAt = parsed.timestamp || now;
    } else if (parsed.status === "read") {
      matchingMessage.status = "read";
      matchingMessage.readAt = parsed.timestamp || now;
    } else if (parsed.status === "failed") {
      matchingMessage.status = "failed";
      matchingMessage.failedAt = parsed.timestamp || now;
    }
  }

  return event;
}

export function addAiRun(run: Omit<AiRun, "id" | "createdAt">) {
  const aiRun: AiRun = {
    id: `air_${crypto.randomUUID()}`,
    createdAt: new Date().toISOString(),
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    reasoningTokens: 0,
    cachedTokens: 0,
    cacheWriteTokens: 0,
    aiCostCredits: 0,
    aiCostUsd: 0,
    usageSource: "none",
    usageMetadata: {},
    ...run
  };
  getStore().aiRuns.push(aiRun);
  return aiRun;
}

export function updateCampaignStatus(id: string, status: Campaign["status"]) {
  const campaign = getStore().campaigns.find((item) => item.id === id);
  if (!campaign) {
    return undefined;
  }

  campaign.status = status;
  campaign.updatedAt = new Date().toISOString();
  if (status === "running") {
    campaign.startedAt = campaign.startedAt || new Date().toISOString();
  }
  if (status === "completed") {
    campaign.completedAt = new Date().toISOString();
  }
  return campaign;
}

export function createCampaign(input: { name: string; templateId: string; segmentDefinition: string }) {
  const campaign: Campaign = {
    id: `cmp_${crypto.randomUUID()}`,
    name: input.name,
    templateId: input.templateId,
    segmentDefinition: input.segmentDefinition,
    status: "draft",
    createdBy: "usr_owner",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    recipients: 0,
    sent: 0,
    delivered: 0,
    read: 0,
    failed: 0
  };

  getStore().campaigns.unshift(campaign);
  return campaign;
}

export function getAnalytics() {
  const store = getStore();
  return {
    newConversations: store.conversations.filter((item) => item.status === "open").length,
    openConversations: store.conversations.filter((item) => item.status === "open").length,
    pendingConversations: store.conversations.filter((item) => item.status === "pending").length,
    aiHandled: store.aiRuns.filter((item) => item.decision === "sent" || item.decision === "drafted").length,
    humanTakeovers: store.conversations.filter((item) => item.humanTakeover).length,
    optedOut: store.contacts.filter((item) => item.optedOut).length,
    campaignSent: store.campaigns.reduce((sum, item) => sum + item.sent, 0),
    campaignFailed: store.campaigns.reduce((sum, item) => sum + item.failed, 0)
  };
}

export function updateConversationStatus(id: string, status: ConversationStatus) {
  return updateConversation(id, { status });
}

export function updateLeadStage(contactId: string, leadStage: LeadStage) {
  return updateContact(contactId, { leadStage });
}
