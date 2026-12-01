import { extractLeadUpdate, type LeadExtractionResult } from "@/lib/ai/lead-extraction";
import { draftReply, type DraftReplyResult } from "@/lib/ai/openrouter";
import { addAiRun, addNote, addOutboundMessage, getAppSettings, updateContact, updateConversation } from "@/lib/data/repository";
import { getServerEnv } from "@/lib/env/server";
import { evaluateAiReply, evaluateGlobalChatbot } from "@/lib/policy/whatsapp";
import type { AiRun, ConversationBundle, Message } from "@/lib/types";
import { sendWhatsAppText } from "@/lib/whatsapp/client";

type ProcessAiReplyOptions = {
  forceDraft?: boolean;
};

type BlockedAiReply = {
  status: "blocked";
  policy: ReturnType<typeof evaluateAiReply>;
  aiRun: AiRun;
  error?: string;
};

type DraftedAiReply = {
  status: "drafted";
  draft: string;
  usedFallback: boolean;
  policy: ReturnType<typeof evaluateAiReply>;
  aiRun: AiRun;
  autoSendBlockedReason?: string;
};

type SentAiReply = {
  status: "sent";
  draft: string;
  usedFallback: boolean;
  policy: ReturnType<typeof evaluateAiReply>;
  aiRun: AiRun;
  message?: Message;
  sendMode: "mock" | "production";
};

export type ProcessAiReplyResult = BlockedAiReply | DraftedAiReply | SentAiReply;

function latestMessageId(bundle: ConversationBundle): string | undefined {
  return bundle.messages.at(-1)?.id;
}

function draftUsageFields(draft: DraftReplyResult) {
  return {
    providerGenerationId: draft.providerGenerationId,
    promptTokens: draft.promptTokens,
    completionTokens: draft.completionTokens,
    totalTokens: draft.totalTokens,
    reasoningTokens: draft.reasoningTokens,
    cachedTokens: draft.cachedTokens,
    cacheWriteTokens: draft.cacheWriteTokens,
    aiCostCredits: draft.aiCostCredits,
    aiCostUsd: draft.aiCostUsd,
    usageSource: draft.usageSource,
    usageMetadata: draft.usageMetadata
  };
}

function aiContext(bundle: ConversationBundle, policy: ReturnType<typeof evaluateAiReply>, extra: Record<string, unknown> = {}) {
  return {
    policy,
    contact: {
      id: bundle.contact.id,
      leadStage: bundle.contact.leadStage,
      leadScore: bundle.contact.leadScore,
      businessType: bundle.contact.businessType,
      serviceInterest: bundle.contact.serviceInterest,
      preferredCallSlot: bundle.contact.preferredCallSlot,
      handoffStatus: bundle.contact.handoffStatus,
      optedOut: bundle.contact.optedOut
    },
    conversation: {
      aiMode: bundle.conversation.aiMode,
      humanTakeover: bundle.conversation.humanTakeover,
      status: bundle.conversation.status
    },
    messageCount: bundle.messages.length,
    noteCount: bundle.notes.length,
    ...extra
  };
}

async function applyLeadExtraction(bundle: ConversationBundle, assistantReply: string): Promise<LeadExtractionResult> {
  const extraction = await extractLeadUpdate({ bundle, assistantReply });
  const now = new Date().toISOString();
  const update = { ...extraction.update };

  if (extraction.shouldEscalate) {
    update.handoffStatus = update.handoffStatus === "notified" ? "notified" : "ready";
    update.humanTakeoverReason = extraction.escalationReason || "Qualified lead is ready for human follow-up.";
    update.teamNotificationReason = update.humanTakeoverReason;
  }

  if (Object.keys(update).length) {
    await updateContact(bundle.contact.id, update);
  }

  if (extraction.shouldEscalate) {
    const reason = extraction.escalationReason || "Qualified lead is ready for human follow-up.";
    await Promise.all([
      updateConversation(bundle.conversation.id, {
        aiEnabled: false,
        aiMode: "off",
        humanTakeover: true,
        status: bundle.conversation.status === "resolved" ? "open" : bundle.conversation.status
      }),
      addNote(
        bundle.conversation.id,
        `Human handoff recommended by AI (${now}): ${reason}`
      )
    ]);
  }

  return extraction;
}

export async function processAiReplyForBundle(
  bundle: ConversationBundle,
  options: ProcessAiReplyOptions = {}
): Promise<ProcessAiReplyResult> {
  if (!options.forceDraft) {
    const settings = await getAppSettings();
    const globalPolicy = evaluateGlobalChatbot(settings);

    if (!globalPolicy.allowed) {
      const aiRun = await addAiRun({
        conversationId: bundle.conversation.id,
        triggerMessageId: latestMessageId(bundle),
        model: "none",
        promptVersion: "sabaiya-ai-agent-v1",
        inputSummary: bundle.conversation.lastMessagePreview,
        retrievedContext: aiContext(bundle, globalPolicy, { appSettings: settings }),
        outputText: "",
        decision: globalPolicy.decision,
        blockedReason: globalPolicy.reason,
        latencyMs: 0
      });

      return { status: "blocked", policy: globalPolicy, aiRun, error: globalPolicy.reason };
    }
  }

  const policy = evaluateAiReply(bundle.conversation, bundle.contact);

  if (!policy.allowed) {
    const aiRun = await addAiRun({
      conversationId: bundle.conversation.id,
      triggerMessageId: latestMessageId(bundle),
      model: "none",
      promptVersion: "sabaiya-ai-agent-v1",
      inputSummary: bundle.conversation.lastMessagePreview,
      retrievedContext: aiContext(bundle, policy),
      outputText: "",
      decision: policy.decision,
      blockedReason: policy.reason,
      latencyMs: 0
    });

    return { status: "blocked", policy, aiRun };
  }

  const env = getServerEnv();
  const draft = await draftReply(bundle);
  const leadExtraction = await applyLeadExtraction(bundle, draft.outputText);

  if (leadExtraction.update.optedOut || leadExtraction.update.leadStage === "lost") {
    const blockedReason = "Lead extraction marked this contact opted out or not interested. AI reply suppressed.";
    const aiRun = await addAiRun({
      conversationId: bundle.conversation.id,
      triggerMessageId: latestMessageId(bundle),
      model: draft.model,
      promptVersion: draft.promptVersion,
      inputSummary: bundle.conversation.lastMessagePreview,
      retrievedContext: aiContext(bundle, policy, { leadExtraction }),
      outputText: draft.outputText,
      decision: "blocked",
      blockedReason,
      latencyMs: draft.latencyMs,
      ...draftUsageFields(draft)
    });

    return { status: "blocked", policy, aiRun, error: blockedReason };
  }

  const autoSendRequested = !options.forceDraft && bundle.conversation.aiMode === "auto";
  const autoSendEnabled = env.AI_AUTO_SEND_ENABLED === "true";

  if (autoSendRequested && autoSendEnabled && !draft.reviewOnly) {
    try {
      const sent = await sendWhatsAppText({
        to: bundle.contact.waId,
        body: draft.outputText
      });
      const message = await addOutboundMessage({
        conversationId: bundle.conversation.id,
        body: draft.outputText,
        senderType: "ai",
        whatsappMessageId: sent.id
      });
      const aiRun = await addAiRun({
        conversationId: bundle.conversation.id,
        triggerMessageId: latestMessageId(bundle),
        model: draft.model,
        promptVersion: draft.promptVersion,
        inputSummary: bundle.conversation.lastMessagePreview,
        retrievedContext: aiContext(bundle, policy, { autoSendEnabled: true, leadExtraction }),
        outputText: draft.outputText,
        decision: "sent",
        latencyMs: draft.latencyMs,
        ...draftUsageFields(draft)
      });

      return {
        status: "sent",
        draft: draft.outputText,
        usedFallback: draft.usedFallback,
        policy,
        aiRun,
        message,
        sendMode: sent.mode
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "WhatsApp send failed.";
      const aiRun = await addAiRun({
        conversationId: bundle.conversation.id,
        triggerMessageId: latestMessageId(bundle),
        model: draft.model,
        promptVersion: draft.promptVersion,
        inputSummary: bundle.conversation.lastMessagePreview,
        retrievedContext: aiContext(bundle, policy, { autoSendEnabled: true, sendFailed: true, leadExtraction }),
        outputText: draft.outputText,
        decision: "blocked",
        blockedReason: message,
        latencyMs: draft.latencyMs,
        ...draftUsageFields(draft)
      });

      return { status: "blocked", policy, aiRun, error: message };
    }
  }

  const autoSendBlockedReason =
    draft.reviewOnly ? "FAQ drafts require staff review." :
    autoSendRequested && !autoSendEnabled ? "AI auto-send is disabled by environment. Draft was created instead." : undefined;
  const aiRun = await addAiRun({
    conversationId: bundle.conversation.id,
    triggerMessageId: latestMessageId(bundle),
    model: draft.model,
    promptVersion: draft.promptVersion,
    inputSummary: bundle.conversation.lastMessagePreview,
    retrievedContext: aiContext(bundle, policy, {
      forceDraft: Boolean(options.forceDraft),
      autoSendEnabled,
      leadExtraction
    }),
    outputText: draft.outputText,
    decision: "drafted",
    blockedReason: autoSendBlockedReason,
    latencyMs: draft.latencyMs,
    ...draftUsageFields(draft)
  });

  return {
    status: "drafted",
    draft: draft.outputText,
    usedFallback: draft.usedFallback,
    policy,
    aiRun,
    autoSendBlockedReason
  };
}
