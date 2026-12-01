export type UserRole = "owner" | "admin" | "agent" | "viewer";

export type User = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl?: string;
};

export type LeadStage =
  | "new"
  | "qualified"
  | "interested"
  | "booked"
  | "won"
  | "lost";

export type HandoffStatus = "not_ready" | "needs_contact" | "ready" | "notified";

export type Contact = {
  id: string;
  waId: string;
  phoneE164: string;
  displayName: string;
  profileName?: string;
  email?: string;
  city?: string;
  source: string;
  businessName?: string;
  businessType?: string;
  painPoint?: string;
  serviceInterest?: string;
  urgency?: string;
  preferredContact?: string;
  preferredCallSlot?: string;
  conversationSummary?: string;
  conversationSummaryUpdatedAt?: string;
  handoffStatus: HandoffStatus;
  handoffReason?: string;
  humanTakeoverReason?: string;
  qualifiedAt?: string;
  leadOrigin: string;
  teamNotificationReason?: string;
  lastTeamNotifiedAt?: string;
  leadStage: LeadStage;
  leadScore: number;
  optedInMarketing: boolean;
  optedInUtility: boolean;
  optedOut: boolean;
  optOutReason?: string;
  lastUserMessageAt?: string;
  lastBusinessMessageAt?: string;
  customerServiceWindowExpiresAt?: string;
  createdAt: string;
  updatedAt: string;
};

export type ConversationStatus = "open" | "pending" | "resolved" | "spam";

export type Conversation = {
  id: string;
  contactId: string;
  channel: "whatsapp";
  status: ConversationStatus;
  assignedUserId?: string;
  aiEnabled: boolean;
  aiMode: "off" | "draft" | "auto";
  humanTakeover: boolean;
  priority: "low" | "normal" | "high";
  lastMessageAt: string;
  lastMessagePreview: string;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
};

export type MessageDirection = "inbound" | "outbound";
export type MessageSenderType = "customer" | "ai" | "human" | "system" | "campaign";
export type MessageStatus = "received" | "queued" | "sent" | "delivered" | "read" | "failed" | "blocked" | "drafted";
export type MessageType = "text" | "image" | "document" | "audio" | "video" | "button" | "interactive" | "template" | "unknown";

export type Message = {
  id: string;
  conversationId: string;
  contactId: string;
  channel: "whatsapp";
  direction: MessageDirection;
  senderType: MessageSenderType;
  senderUserId?: string;
  whatsappMessageId?: string;
  whatsappContextMessageId?: string;
  messageType: MessageType;
  body: string;
  mediaUrl?: string;
  templateName?: string;
  templateLanguage?: string;
  templateVariables?: Record<string, string>;
  status: MessageStatus;
  errorCode?: string;
  errorMessage?: string;
  rawPayload?: unknown;
  createdAt: string;
  sentAt?: string;
  deliveredAt?: string;
  readAt?: string;
  failedAt?: string;
};

export type MessageStatusEvent = {
  id: string;
  messageId?: string;
  whatsappMessageId: string;
  status: string;
  timestamp?: string;
  pricingCategory?: string;
  conversationIdFromMeta?: string;
  rawPayload: unknown;
  createdAt: string;
};

export type Template = {
  id: string;
  name: string;
  language: string;
  category: "marketing" | "utility" | "authentication" | "service";
  status: "approved" | "pending" | "rejected" | "paused";
  body: string;
  variablesSchema: string[];
  metaTemplateId?: string;
  createdAt: string;
  updatedAt: string;
};

export type Campaign = {
  id: string;
  name: string;
  templateId: string;
  segmentDefinition: string;
  status: "draft" | "scheduled" | "running" | "paused" | "completed" | "failed";
  createdBy: string;
  scheduledAt?: string;
  startedAt?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
  recipients: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
};

export type Note = {
  id: string;
  contactId: string;
  conversationId: string;
  userId: string;
  body: string;
  createdAt: string;
};

export type AiUsageSource = "openrouter_usage" | "price_estimate" | "fallback" | "none";

export type ConversationAiUsage = {
  runCount: number;
  providerCostRunCount: number;
  estimatedCostRunCount: number;
  fallbackRunCount: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  reasoningTokens: number;
  cachedTokens: number;
  cacheWriteTokens: number;
  costCredits: number;
  costUsd: number;
};

export type AiRun = {
  id: string;
  conversationId: string;
  triggerMessageId?: string;
  model: string;
  promptVersion: string;
  inputSummary: string;
  retrievedContext: unknown;
  outputText: string;
  decision: "sent" | "drafted" | "blocked" | "escalated" | "ignored";
  blockedReason?: string;
  latencyMs: number;
  providerGenerationId?: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  reasoningTokens?: number;
  cachedTokens?: number;
  cacheWriteTokens?: number;
  aiCostCredits?: number;
  aiCostUsd?: number;
  usageSource?: AiUsageSource;
  usageMetadata?: unknown;
  createdAt: string;
};

export type AppSettings = {
  chatbotActive: boolean;
  updatedBy?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type AuditLog = {
  id: string;
  actorUserId?: string;
  actorType: "user" | "system" | "webhook" | "ai";
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: unknown;
  createdAt: string;
};

export type ConversationBundle = {
  conversation: Conversation;
  contact: Contact;
  assignedUser?: User;
  messages: Message[];
  notes: Note[];
  aiUsage: ConversationAiUsage;
};
