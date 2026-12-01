import * as insforge from "@/lib/data/insforge-store";
import * as mock from "@/lib/mock/store";
import { shouldUseInsForgeData } from "@/lib/insforge/admin";
import type {
  AiRun,
  AppSettings,
  Campaign,
  Contact,
  Conversation,
  ConversationBundle,
  Message,
  MessageStatusEvent,
  Note,
  Template,
  User
} from "@/lib/types";
import type { ParsedInboundMessage, ParsedStatusEvent } from "@/lib/whatsapp/webhook";

type Analytics = {
  newConversations: number;
  openConversations: number;
  pendingConversations: number;
  aiHandled: number;
  humanTakeovers: number;
  optedOut: number;
  campaignSent: number;
  campaignFailed: number;
};

function live() {
  return shouldUseInsForgeData();
}

export async function getUsers(): Promise<User[]> {
  return live() ? insforge.getUsers() : mock.getUsers();
}

export async function getAppSettings(): Promise<AppSettings> {
  return live() ? insforge.getAppSettings() : mock.getAppSettings();
}

export async function updateAppSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  return live() ? insforge.updateAppSettings(patch) : mock.updateAppSettings(patch);
}

export async function getTemplates(): Promise<Template[]> {
  return live() ? insforge.getTemplates() : mock.getTemplates();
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
  return live() ? insforge.syncTemplatesFromMeta(templates) : mock.getTemplates();
}

export async function getCampaigns(): Promise<Campaign[]> {
  return live() ? insforge.getCampaigns() : mock.getCampaigns();
}

export async function getContacts(): Promise<Contact[]> {
  return live() ? insforge.getContacts() : mock.getContacts();
}

export async function getConversationBundles(): Promise<ConversationBundle[]> {
  return live() ? insforge.getConversationBundles() : mock.getConversationBundles();
}

export async function getConversationBundle(id: string): Promise<ConversationBundle | undefined> {
  return live() ? insforge.getConversationBundle(id) : mock.getConversationBundle(id);
}

export async function updateConversation(id: string, patch: Partial<Conversation>): Promise<ConversationBundle | undefined> {
  return live() ? insforge.updateConversation(id, patch) : mock.updateConversation(id, patch);
}

export async function updateContact(id: string, patch: Partial<Contact>): Promise<Contact | undefined> {
  return live() ? insforge.updateContact(id, patch) : mock.updateContact(id, patch);
}

export async function addNote(conversationId: string, body: string): Promise<Note | undefined> {
  return live() ? insforge.addNote(conversationId, body) : mock.addNote(conversationId, body);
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
  return live() ? insforge.addOutboundMessage(input) : mock.addOutboundMessage(input);
}

export async function ingestInboundMessage(parsed: ParsedInboundMessage): Promise<{ message: Message; deduped: boolean }> {
  return live() ? insforge.ingestInboundMessage(parsed) : mock.ingestInboundMessage(parsed);
}

export async function ingestStatusEvent(parsed: ParsedStatusEvent): Promise<MessageStatusEvent> {
  return live() ? insforge.ingestStatusEvent(parsed) : mock.ingestStatusEvent(parsed);
}

export async function addAiRun(run: Omit<AiRun, "id" | "createdAt">): Promise<AiRun> {
  return live() ? insforge.addAiRun(run) : mock.addAiRun(run);
}

export async function updateCampaignStatus(id: string, status: Campaign["status"]): Promise<Campaign | undefined> {
  return live() ? insforge.updateCampaignStatus(id, status) : mock.updateCampaignStatus(id, status);
}

export async function createCampaign(input: { name: string; templateId: string; segmentDefinition: string }): Promise<Campaign> {
  return live() ? insforge.createCampaign(input) : mock.createCampaign(input);
}

export async function getAnalytics(): Promise<Analytics> {
  return live() ? insforge.getAnalytics() : mock.getAnalytics();
}

export async function updateConversationStatus(id: string, status: Conversation["status"]): Promise<ConversationBundle | undefined> {
  return live() ? insforge.updateConversationStatus(id, status) : mock.updateConversationStatus(id, status);
}
