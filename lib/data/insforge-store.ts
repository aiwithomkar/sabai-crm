import { createInsForgeAdminClient } from "@/lib/insforge/admin";
import { serviceWindowExpiresAt } from "@/lib/policy/whatsapp";
import type {
  AiRun,
  AppSettings,
  Campaign,
  Contact,
  Conversation,
  ConversationAiUsage,
  ConversationBundle,
  Message,
  MessageStatusEvent,
  Note,
  Template,
  User
} from "@/lib/types";
import type { ParsedInboundMessage, ParsedStatusEvent } from "@/lib/whatsapp/webhook";

type DbClient = NonNullable<ReturnType<typeof createInsForgeAdminClient>>;
// InsForge/PostgREST rows are dynamic at the SDK boundary; mappers below narrow each field.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

function db(): DbClient {
  const client = createInsForgeAdminClient();
  if (!client) {
    throw new Error("InsForge admin env is missing. Set INSFORGE_API_KEY and INSFORGE_URL or NEXT_PUBLIC_INSFORGE_URL.");
  }

  return client;
}

function compact<T extends Record<string, unknown>>(value: T) {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as Partial<T>;
}

function numeric(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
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

function aggregateAiUsage(rows: Row[]): ConversationAiUsage {
  return rows.reduce<ConversationAiUsage>((total, row) => ({
    runCount: total.runCount + 1,
    providerCostRunCount: total.providerCostRunCount + (row.usage_source === "openrouter_usage" ? 1 : 0),
    estimatedCostRunCount: total.estimatedCostRunCount + (row.usage_source === "price_estimate" ? 1 : 0),
    fallbackRunCount: total.fallbackRunCount + (row.usage_source === "fallback" || row.usage_source === "none" ? 1 : 0),
    promptTokens: total.promptTokens + numeric(row.prompt_tokens),
    completionTokens: total.completionTokens + numeric(row.completion_tokens),
    totalTokens: total.totalTokens + numeric(row.total_tokens),
    reasoningTokens: total.reasoningTokens + numeric(row.reasoning_tokens),
    cachedTokens: total.cachedTokens + numeric(row.cached_tokens),
    cacheWriteTokens: total.cacheWriteTokens + numeric(row.cache_write_tokens),
    costCredits: total.costCredits + numeric(row.ai_cost_credits),
    costUsd: total.costUsd + numeric(row.ai_cost_usd)
  }), emptyAiUsage());
}

function throwIfError(error: unknown, action: string): asserts error is null | undefined {
  if (error) {
    const message = error instanceof Error ? error.message : JSON.stringify(error);
    throw new Error(`${action} failed: ${message}`);
  }
}

function toUser(row: Row): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    avatarUrl: row.avatar_url ?? undefined
  };
}

function defaultAppSettings(): AppSettings {
  const now = new Date().toISOString();
  return {
    chatbotActive: true,
    createdAt: now,
    updatedAt: now
  };
}

function toAppSettings(row: Row): AppSettings {
  return {
    chatbotActive: row.chatbot_active !== false,
    updatedBy: row.updated_by ?? undefined,
    createdAt: row.created_at ?? undefined,
    updatedAt: row.updated_at ?? undefined
  };
}

function isMissingAppSettingsTable(error: unknown) {
  const text = typeof error === "string" ? error : JSON.stringify(error);
  return /app_settings|relation .* does not exist|schema cache/i.test(text);
}

function toContact(row: Row): Contact {
  return {
    id: row.id,
    waId: row.wa_id,
    phoneE164: row.phone_e164,
    displayName: row.display_name,
    profileName: row.profile_name ?? undefined,
    email: row.email ?? undefined,
    city: row.city ?? undefined,
    source: row.source,
    businessName: row.business_name ?? undefined,
    businessType: row.business_type ?? undefined,
    painPoint: row.pain_point ?? undefined,
    serviceInterest: row.service_interest ?? undefined,
    urgency: row.urgency ?? undefined,
    preferredContact: row.preferred_contact ?? undefined,
    preferredCallSlot: row.preferred_call_slot ?? undefined,
    conversationSummary: row.conversation_summary ?? undefined,
    conversationSummaryUpdatedAt: row.conversation_summary_updated_at ?? undefined,
    handoffStatus: row.handoff_status ?? "not_ready",
    handoffReason: row.handoff_reason ?? undefined,
    humanTakeoverReason: row.human_takeover_reason ?? undefined,
    qualifiedAt: row.qualified_at ?? undefined,
    leadOrigin: row.lead_origin ?? "organic",
    teamNotificationReason: row.team_notification_reason ?? undefined,
    lastTeamNotifiedAt: row.last_team_notified_at ?? undefined,
    leadStage: row.lead_stage,
    leadScore: row.lead_score,
    optedInMarketing: row.opted_in_marketing,
    optedInUtility: row.opted_in_utility,
    optedOut: row.opted_out,
    optOutReason: row.opt_out_reason ?? undefined,
    lastUserMessageAt: row.last_user_message_at ?? undefined,
    lastBusinessMessageAt: row.last_business_message_at ?? undefined,
    customerServiceWindowExpiresAt: row.customer_service_window_expires_at ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function toConversation(row: Row): Conversation {
  return {
    id: row.id,
    contactId: row.contact_id,
    channel: row.channel,
    status: row.status,
    assignedUserId: row.assigned_user_id ?? undefined,
    aiEnabled: row.ai_enabled,
    aiMode: row.ai_mode,
    humanTakeover: row.human_takeover,
    priority: row.priority,
    lastMessageAt: row.last_message_at,
    lastMessagePreview: row.last_message_preview,
    unreadCount: row.unread_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function toMessage(row: Row): Message {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    contactId: row.contact_id,
    channel: row.channel,
    direction: row.direction,
    senderType: row.sender_type,
    senderUserId: row.sender_user_id ?? undefined,
    whatsappMessageId: row.whatsapp_message_id ?? undefined,
    whatsappContextMessageId: row.whatsapp_context_message_id ?? undefined,
    messageType: row.message_type,
    body: row.body,
    mediaUrl: row.media_url ?? undefined,
    templateName: row.template_name ?? undefined,
    templateLanguage: row.template_language ?? undefined,
    templateVariables: row.template_variables ?? undefined,
    status: row.status,
    errorCode: row.error_code ?? undefined,
    errorMessage: row.error_message ?? undefined,
    rawPayload: row.raw_payload ?? undefined,
    createdAt: row.created_at,
    sentAt: row.sent_at ?? undefined,
    deliveredAt: row.delivered_at ?? undefined,
    readAt: row.read_at ?? undefined,
    failedAt: row.failed_at ?? undefined
  };
}

function toTemplate(row: Row): Template {
  return {
    id: row.id,
    name: row.name,
    language: row.language,
    category: row.category,
    status: row.status,
    body: row.body,
    variablesSchema: Array.isArray(row.variables_schema) ? row.variables_schema : [],
    metaTemplateId: row.meta_template_id ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function segmentToString(value: unknown): string {
  if (!value) {
    return "";
  }
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "object" && "description" in value && typeof value.description === "string") {
    return value.description;
  }
  return JSON.stringify(value);
}

function toCampaign(row: Row, counts?: { recipients: number; sent: number; delivered: number; read: number; failed: number }): Campaign {
  return {
    id: row.id,
    name: row.name,
    templateId: row.template_id,
    segmentDefinition: segmentToString(row.segment_definition),
    status: row.status,
    createdBy: row.created_by ?? "",
    scheduledAt: row.scheduled_at ?? undefined,
    startedAt: row.started_at ?? undefined,
    completedAt: row.completed_at ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    recipients: counts?.recipients ?? 0,
    sent: counts?.sent ?? 0,
    delivered: counts?.delivered ?? 0,
    read: counts?.read ?? 0,
    failed: counts?.failed ?? 0
  };
}

function toNote(row: Row): Note {
  return {
    id: row.id,
    contactId: row.contact_id,
    conversationId: row.conversation_id,
    userId: row.user_id ?? "",
    body: row.body,
    createdAt: row.created_at
  };
}

function toAiRun(row: Row): AiRun {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    triggerMessageId: row.trigger_message_id ?? undefined,
    model: row.model,
    promptVersion: row.prompt_version,
    inputSummary: row.input_summary,
    retrievedContext: row.retrieved_context,
    outputText: row.output_text,
    decision: row.decision,
    blockedReason: row.blocked_reason ?? undefined,
    latencyMs: row.latency_ms,
    providerGenerationId: row.provider_generation_id ?? undefined,
    promptTokens: numeric(row.prompt_tokens),
    completionTokens: numeric(row.completion_tokens),
    totalTokens: numeric(row.total_tokens),
    reasoningTokens: numeric(row.reasoning_tokens),
    cachedTokens: numeric(row.cached_tokens),
    cacheWriteTokens: numeric(row.cache_write_tokens),
    aiCostCredits: numeric(row.ai_cost_credits),
    aiCostUsd: numeric(row.ai_cost_usd),
    usageSource: row.usage_source ?? "none",
    usageMetadata: row.usage_metadata ?? undefined,
    createdAt: row.created_at
  };
}

export async function getUsers(): Promise<User[]> {
  const { data, error } = await db().database.from("users").select("*").order("name");
  throwIfError(error, "Load users");
  return (data ?? []).map(toUser);
}

export async function getAppSettings(): Promise<AppSettings> {
  const { data, error } = await db().database.from("app_settings").select("*").eq("key", "global").maybeSingle();
  if (error) {
    if (isMissingAppSettingsTable(error)) {
      return defaultAppSettings();
    }
    throwIfError(error, "Load app settings");
  }

  return data ? toAppSettings(data) : defaultAppSettings();
}

export async function updateAppSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const now = new Date().toISOString();
  const dbPatch = compact({
    chatbot_active: patch.chatbotActive,
    updated_by: patch.updatedBy,
    updated_at: now
  });

  const { data, error } = await db().database.from("app_settings").update(dbPatch).eq("key", "global").select().maybeSingle();
  throwIfError(error, "Update app settings");

  if (data) {
    return toAppSettings(data);
  }

  const { data: inserted, error: insertError } = await db()
    .database.from("app_settings")
    .insert([
      {
        key: "global",
        chatbot_active: patch.chatbotActive ?? true,
        updated_by: patch.updatedBy,
        updated_at: now
      }
    ])
    .select()
    .single();
  throwIfError(insertError, "Create app settings");
  return toAppSettings(inserted);
}

export async function getContacts(): Promise<Contact[]> {
  const { data, error } = await db().database.from("contacts").select("*").order("updated_at", { ascending: false });
  throwIfError(error, "Load contacts");
  return (data ?? []).map(toContact);
}

export async function getTemplates(): Promise<Template[]> {
  const { data, error } = await db().database.from("templates").select("*").order("name");
  throwIfError(error, "Load templates");
  return (data ?? []).map(toTemplate);
}

export async function syncTemplatesFromMeta(
  templates: Array<{
    name: string;
    language: string;
    category: string;
    status: string;
    body: string;
    variablesSchema: string[];
    metaTemplateId?: string;
  }>
): Promise<Template[]> {
  const synced: Template[] = [];

  for (const template of templates) {
    const existing = await db()
      .database.from("templates")
      .select("*")
      .eq("name", template.name)
      .eq("language", template.language)
      .maybeSingle();
    throwIfError(existing.error, "Load existing template");

    const payload = {
      name: template.name,
      language: template.language,
      category: template.category.toLowerCase(),
      status: template.status.toLowerCase(),
      body: template.body,
      variables_schema: template.variablesSchema,
      meta_template_id: template.metaTemplateId,
      updated_at: new Date().toISOString()
    };

    if (existing.data) {
      const { data, error } = await db()
        .database.from("templates")
        .update(payload)
        .eq("id", existing.data.id)
        .select()
        .single();
      throwIfError(error, "Update template");
      synced.push(toTemplate(data));
    } else {
      const { data, error } = await db().database.from("templates").insert([payload]).select().single();
      throwIfError(error, "Insert template");
      synced.push(toTemplate(data));
    }
  }

  return synced;
}

export async function getCampaigns(): Promise<Campaign[]> {
  const { data, error } = await db().database.from("campaigns").select("*").order("created_at", { ascending: false });
  throwIfError(error, "Load campaigns");
  return (data ?? []).map((row: Row) => toCampaign(row));
}

async function buildBundles(conversationRows: Row[]): Promise<ConversationBundle[]> {
  if (!conversationRows.length) {
    return [];
  }

  const contactIds = [...new Set(conversationRows.map((row) => row.contact_id))];
  const conversationIds = conversationRows.map((row) => row.id);
  const assignedIds = [...new Set(conversationRows.map((row) => row.assigned_user_id).filter(Boolean))];

  const [contactsResult, messagesResult, notesResult, usersResult, aiRunsResult] = await Promise.all([
    db().database.from("contacts").select("*").in("id", contactIds),
    db().database.from("messages").select("*").in("conversation_id", conversationIds).order("created_at"),
    db().database.from("notes").select("*").in("conversation_id", conversationIds).order("created_at", { ascending: false }),
    assignedIds.length ? db().database.from("users").select("*").in("id", assignedIds) : Promise.resolve({ data: [], error: null }),
    db()
      .database.from("ai_runs")
      .select("conversation_id,prompt_tokens,completion_tokens,total_tokens,reasoning_tokens,cached_tokens,cache_write_tokens,ai_cost_credits,ai_cost_usd,usage_source")
      .in("conversation_id", conversationIds)
  ]);

  throwIfError(contactsResult.error, "Load bundle contacts");
  throwIfError(messagesResult.error, "Load bundle messages");
  throwIfError(notesResult.error, "Load bundle notes");
  throwIfError(usersResult.error, "Load bundle users");
  throwIfError(aiRunsResult.error, "Load bundle AI usage");

  const contacts = new Map((contactsResult.data ?? []).map((row: Row) => [row.id, toContact(row)]));
  const users = new Map((usersResult.data ?? []).map((row: Row) => [row.id, toUser(row)]));
  const messages = (messagesResult.data ?? []).map(toMessage);
  const notes = (notesResult.data ?? []).map(toNote);
  const aiRowsByConversation = new Map<string, Row[]>();
  for (const row of aiRunsResult.data ?? []) {
    const rows = aiRowsByConversation.get(row.conversation_id) ?? [];
    rows.push(row);
    aiRowsByConversation.set(row.conversation_id, rows);
  }

  return conversationRows
    .map((row) => {
      const conversation = toConversation(row);
      const contact = contacts.get(conversation.contactId);
      if (!contact) {
        return undefined;
      }

      return {
        conversation,
        contact,
        assignedUser: conversation.assignedUserId ? users.get(conversation.assignedUserId) : undefined,
        messages: messages.filter((message) => message.conversationId === conversation.id),
        notes: notes.filter((note) => note.conversationId === conversation.id),
        aiUsage: aggregateAiUsage(aiRowsByConversation.get(conversation.id) ?? [])
      };
    })
    .filter(Boolean) as ConversationBundle[];
}

export async function getConversationBundles(): Promise<ConversationBundle[]> {
  const { data, error } = await db().database.from("conversations").select("*").order("last_message_at", { ascending: false });
  throwIfError(error, "Load conversations");
  return buildBundles(data ?? []);
}

export async function getConversationBundle(id: string): Promise<ConversationBundle | undefined> {
  const { data, error } = await db().database.from("conversations").select("*").eq("id", id).maybeSingle();
  throwIfError(error, "Load conversation");
  if (!data) {
    return undefined;
  }

  return (await buildBundles([data]))[0];
}

export async function updateConversation(id: string, patch: Partial<Conversation>): Promise<ConversationBundle | undefined> {
  const dbPatch = compact({
    status: patch.status,
    assigned_user_id: patch.assignedUserId,
    ai_enabled: patch.aiEnabled,
    ai_mode: patch.aiMode,
    human_takeover: patch.humanTakeover,
    priority: patch.priority,
    unread_count: patch.unreadCount,
    updated_at: new Date().toISOString()
  });

  if (Object.keys(dbPatch).length > 1) {
    const { error } = await db().database.from("conversations").update(dbPatch).eq("id", id);
    throwIfError(error, "Update conversation");
  }

  return getConversationBundle(id);
}

export async function updateContact(id: string, patch: Partial<Contact>): Promise<Contact | undefined> {
  const dbPatch = compact({
    display_name: patch.displayName,
    email: patch.email,
    city: patch.city,
    business_name: patch.businessName,
    business_type: patch.businessType,
    pain_point: patch.painPoint,
    service_interest: patch.serviceInterest,
    urgency: patch.urgency,
    preferred_contact: patch.preferredContact,
    preferred_call_slot: patch.preferredCallSlot,
    conversation_summary: patch.conversationSummary,
    conversation_summary_updated_at: patch.conversationSummaryUpdatedAt,
    handoff_status: patch.handoffStatus,
    handoff_reason: patch.handoffReason,
    human_takeover_reason: patch.humanTakeoverReason,
    qualified_at: patch.qualifiedAt,
    lead_origin: patch.leadOrigin,
    team_notification_reason: patch.teamNotificationReason,
    last_team_notified_at: patch.lastTeamNotifiedAt,
    lead_stage: patch.leadStage,
    lead_score: patch.leadScore,
    opted_in_marketing: patch.optedInMarketing,
    opted_in_utility: patch.optedInUtility,
    opted_out: patch.optedOut,
    opt_out_reason: patch.optOutReason,
    updated_at: new Date().toISOString()
  });

  const { data, error } = await db().database.from("contacts").update(dbPatch).eq("id", id).select().maybeSingle();
  throwIfError(error, "Update contact");
  return data ? toContact(data) : undefined;
}

export async function addNote(conversationId: string, body: string): Promise<Note | undefined> {
  const bundle = await getConversationBundle(conversationId);
  if (!bundle) {
    return undefined;
  }

  const { data, error } = await db()
    .database.from("notes")
    .insert([{ contact_id: bundle.contact.id, conversation_id: conversationId, body }])
    .select()
    .single();
  throwIfError(error, "Add note");
  return toNote(data);
}

export async function addOutboundMessage(input: {
  conversationId: string;
  body: string;
  senderType: "human" | "ai" | "campaign";
  whatsappMessageId?: string;
  templateName?: string;
  templateLanguage?: string;
  templateVariables?: Record<string, string>;
}): Promise<Message | undefined> {
  const bundle = await getConversationBundle(input.conversationId);
  if (!bundle) {
    return undefined;
  }

  const now = new Date().toISOString();
  const { data, error } = await db()
    .database.from("messages")
    .insert([
      {
        conversation_id: input.conversationId,
        contact_id: bundle.contact.id,
        channel: "whatsapp",
        direction: "outbound",
        sender_type: input.senderType,
        whatsapp_message_id: input.whatsappMessageId,
        message_type: input.templateName ? "template" : "text",
        body: input.body,
        template_name: input.templateName,
        template_language: input.templateLanguage,
        template_variables: input.templateVariables ?? {},
        status: "sent",
        created_at: now,
        sent_at: now
      }
    ])
    .select()
    .single();
  throwIfError(error, "Add outbound message");

  await Promise.all([
    db().database.from("contacts").update({ last_business_message_at: now, updated_at: now }).eq("id", bundle.contact.id),
    db()
      .database.from("conversations")
      .update({ last_message_at: now, last_message_preview: input.body, updated_at: now })
      .eq("id", input.conversationId)
  ]);

  await db()
    .database.from("audit_logs")
    .insert([
      {
        actor_type: input.senderType === "ai" ? "ai" : "user",
        action: input.templateName ? "template_message_sent" : "freeform_message_sent",
        entity_type: "message",
        entity_id: data.id,
        metadata: { senderType: input.senderType }
      }
    ]);

  return toMessage(data);
}

export async function ingestInboundMessage(parsed: ParsedInboundMessage) {
  const existing = await db()
    .database.from("messages")
    .select("*")
    .eq("whatsapp_message_id", parsed.whatsappMessageId)
    .maybeSingle();
  throwIfError(existing.error, "Check duplicate inbound message");
  if (existing.data) {
    return { message: toMessage(existing.data), deduped: true };
  }

  const now = new Date().toISOString();
  const contactPatch = {
    phone_e164: parsed.phoneE164,
    display_name: parsed.profileName || parsed.phoneE164,
    profile_name: parsed.profileName,
    last_user_message_at: parsed.timestamp,
    customer_service_window_expires_at: serviceWindowExpiresAt(parsed.timestamp),
    opted_out: parsed.optOutReason ? true : undefined,
    opt_out_reason: parsed.optOutReason,
    opted_in_marketing: parsed.optOutReason ? false : undefined,
    opted_in_utility: parsed.optOutReason ? false : undefined,
    lead_stage: parsed.aiStopReason ? "lost" : undefined,
    lead_score: parsed.aiStopReason ? 10 : undefined,
    updated_at: now
  };

  const contactResult = await db().database.from("contacts").select("*").eq("wa_id", parsed.waId).maybeSingle();
  throwIfError(contactResult.error, "Load inbound contact");

  let contact: Contact;
  if (contactResult.data) {
    const { data, error } = await db()
      .database.from("contacts")
      .update(compact(contactPatch))
      .eq("id", contactResult.data.id)
      .select()
      .single();
    throwIfError(error, "Update inbound contact");
    contact = toContact(data);
  } else {
    const { data, error } = await db()
      .database.from("contacts")
      .insert([
        {
          wa_id: parsed.waId,
          phone_e164: parsed.phoneE164,
          display_name: parsed.profileName || parsed.phoneE164,
          profile_name: parsed.profileName,
          source: "WhatsApp inbound",
          handoff_status: "not_ready",
          lead_origin: "organic",
          lead_stage: parsed.aiStopReason ? "lost" : "new",
          lead_score: parsed.aiStopReason ? 10 : 30,
          opted_in_marketing: false,
          opted_in_utility: !parsed.optOutReason,
          opted_out: Boolean(parsed.optOutReason),
          opt_out_reason: parsed.optOutReason,
          last_user_message_at: parsed.timestamp,
          customer_service_window_expires_at: serviceWindowExpiresAt(parsed.timestamp)
        }
      ])
      .select()
      .single();
    throwIfError(error, "Create inbound contact");
    contact = toContact(data);
  }

  const conversationResult = await db()
    .database.from("conversations")
    .select("*")
    .eq("contact_id", contact.id)
    .eq("channel", "whatsapp")
    .maybeSingle();
  throwIfError(conversationResult.error, "Load inbound conversation");

  let conversation: Conversation;
  if (conversationResult.data) {
    const currentUnread = Number(conversationResult.data.unread_count || 0);
    const { data, error } = await db()
      .database.from("conversations")
      .update({
        last_message_at: parsed.timestamp,
        last_message_preview: parsed.body,
        unread_count: currentUnread + 1,
        status: conversationResult.data.status === "resolved" ? "open" : conversationResult.data.status,
        ai_enabled: parsed.optOutReason || parsed.aiStopReason ? false : conversationResult.data.ai_enabled,
        ai_mode: parsed.optOutReason || parsed.aiStopReason ? "off" : conversationResult.data.ai_mode,
        updated_at: now
      })
      .eq("id", conversationResult.data.id)
      .select()
      .single();
    throwIfError(error, "Update inbound conversation");
    conversation = toConversation(data);
  } else {
    const { data, error } = await db()
      .database.from("conversations")
      .insert([
        {
          contact_id: contact.id,
          channel: "whatsapp",
          status: "open",
          ai_enabled: !parsed.optOutReason && !parsed.aiStopReason,
          ai_mode: parsed.optOutReason || parsed.aiStopReason ? "off" : "auto",
          human_takeover: false,
          priority: "normal",
          last_message_at: parsed.timestamp,
          last_message_preview: parsed.body,
          unread_count: 1
        }
      ])
      .select()
      .single();
    throwIfError(error, "Create inbound conversation");
    conversation = toConversation(data);
  }

  const { data: messageData, error: messageError } = await db()
    .database.from("messages")
    .insert([
      {
        conversation_id: conversation.id,
        contact_id: contact.id,
        channel: "whatsapp",
        direction: "inbound",
        sender_type: "customer",
        whatsapp_message_id: parsed.whatsappMessageId,
        message_type: parsed.messageType,
        body: parsed.body,
        status: "received",
        raw_payload: parsed.rawPayload,
        created_at: parsed.timestamp
      }
    ])
    .select()
    .single();
  throwIfError(messageError, "Insert inbound message");

  await db()
    .database.from("audit_logs")
    .insert([
      {
        actor_type: "webhook",
        action: parsed.optOutReason ? "inbound_opt_out_received" : parsed.aiStopReason ? "inbound_ai_stop_received" : "inbound_message_received",
        entity_type: "message",
        entity_id: messageData.id,
        metadata: { whatsappMessageId: parsed.whatsappMessageId, optOutReason: parsed.optOutReason, aiStopReason: parsed.aiStopReason }
      }
    ]);

  return { message: toMessage(messageData), deduped: false };
}

export async function ingestStatusEvent(parsed: ParsedStatusEvent): Promise<MessageStatusEvent> {
  const matching = await db()
    .database.from("messages")
    .select("*")
    .eq("whatsapp_message_id", parsed.whatsappMessageId)
    .maybeSingle();
  throwIfError(matching.error, "Load status message");

  const { data, error } = await db()
    .database.from("message_status_events")
    .insert([
      {
        message_id: matching.data?.id,
        whatsapp_message_id: parsed.whatsappMessageId,
        status: parsed.status,
        timestamp: parsed.timestamp,
        pricing_category: parsed.pricingCategory,
        conversation_id_from_meta: parsed.conversationIdFromMeta,
        raw_payload: parsed.rawPayload
      }
    ])
    .select()
    .single();
  throwIfError(error, "Insert status event");

  if (matching.data) {
    const patch =
      parsed.status === "delivered"
        ? { status: "delivered", delivered_at: parsed.timestamp }
        : parsed.status === "read"
          ? { status: "read", read_at: parsed.timestamp }
          : parsed.status === "failed"
            ? { status: "failed", failed_at: parsed.timestamp }
            : { status: parsed.status };
    await db().database.from("messages").update(compact(patch)).eq("id", matching.data.id);
  }

  return {
    id: data.id,
    messageId: data.message_id ?? undefined,
    whatsappMessageId: data.whatsapp_message_id,
    status: data.status,
    timestamp: data.timestamp ?? undefined,
    pricingCategory: data.pricing_category ?? undefined,
    conversationIdFromMeta: data.conversation_id_from_meta ?? undefined,
    rawPayload: data.raw_payload,
    createdAt: data.created_at
  };
}

export async function addAiRun(run: Omit<AiRun, "id" | "createdAt">): Promise<AiRun> {
  const { data, error } = await db()
    .database.from("ai_runs")
    .insert([
      {
        conversation_id: run.conversationId,
        trigger_message_id: run.triggerMessageId,
        model: run.model,
        prompt_version: run.promptVersion,
        input_summary: run.inputSummary,
        retrieved_context: run.retrievedContext,
        output_text: run.outputText,
        decision: run.decision,
        blocked_reason: run.blockedReason,
        latency_ms: run.latencyMs,
        provider_generation_id: run.providerGenerationId,
        prompt_tokens: run.promptTokens ?? 0,
        completion_tokens: run.completionTokens ?? 0,
        total_tokens: run.totalTokens ?? 0,
        reasoning_tokens: run.reasoningTokens ?? 0,
        cached_tokens: run.cachedTokens ?? 0,
        cache_write_tokens: run.cacheWriteTokens ?? 0,
        ai_cost_credits: run.aiCostCredits ?? 0,
        ai_cost_usd: run.aiCostUsd ?? 0,
        usage_source: run.usageSource ?? "none",
        usage_metadata: run.usageMetadata ?? {}
      }
    ])
    .select()
    .single();
  throwIfError(error, "Insert AI run");
  return toAiRun(data);
}

export async function updateCampaignStatus(id: string, status: Campaign["status"]): Promise<Campaign | undefined> {
  const patch = compact({
    status,
    started_at: status === "running" ? new Date().toISOString() : undefined,
    completed_at: status === "completed" ? new Date().toISOString() : undefined,
    updated_at: new Date().toISOString()
  });
  const { data, error } = await db().database.from("campaigns").update(patch).eq("id", id).select().maybeSingle();
  throwIfError(error, "Update campaign");
  return data ? toCampaign(data) : undefined;
}

export async function createCampaign(input: { name: string; templateId: string; segmentDefinition: string }): Promise<Campaign> {
  const { data, error } = await db()
    .database.from("campaigns")
    .insert([
      {
        name: input.name,
        template_id: input.templateId,
        segment_definition: { description: input.segmentDefinition },
        status: "draft"
      }
    ])
    .select()
    .single();
  throwIfError(error, "Create campaign");
  return toCampaign(data);
}

export async function getAnalytics() {
  const [conversations, contacts, campaigns, aiRuns] = await Promise.all([
    getConversationBundles(),
    getContacts(),
    getCampaigns(),
    db().database.from("ai_runs").select("*")
  ]);
  throwIfError(aiRuns.error, "Load AI analytics");

  return {
    newConversations: conversations.filter((item) => item.conversation.status === "open").length,
    openConversations: conversations.filter((item) => item.conversation.status === "open").length,
    pendingConversations: conversations.filter((item) => item.conversation.status === "pending").length,
    aiHandled: (aiRuns.data ?? []).filter((item: Row) => item.decision === "sent" || item.decision === "drafted").length,
    humanTakeovers: conversations.filter((item) => item.conversation.humanTakeover).length,
    optedOut: contacts.filter((item) => item.optedOut).length,
    campaignSent: campaigns.reduce((sum, item) => sum + item.sent, 0),
    campaignFailed: campaigns.reduce((sum, item) => sum + item.failed, 0)
  };
}

export async function updateConversationStatus(id: string, status: Conversation["status"]) {
  return updateConversation(id, { status });
}
