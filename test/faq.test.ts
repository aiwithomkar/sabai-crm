import { describe, expect, it } from "vitest";
import { findFaq } from "../lib/ai/faq";

describe("ad inquiry FAQ", () => {
  it.each([
    ["Could I book a discovery call?", "booking", 1],
    ["How much will my quotation be?", "scope", 2],
    ["Can we see a mockup?", "prototype", 2],
    ["Can you group WhatsApp ad inquiries?", "inbox", 1],
    ["What is my refund balance?", null, 2],
    ["quote appointment", null, 2],
    ["", null, 2]
  ])("routes %s", async (question, expected, attempts) => {
    const result = await findFaq(String(question));
    expect(result.evidence?.id ?? null).toBe(expected);
    expect(result.attempts).toBe(attempts);
  });
});

import { afterEach, vi } from "vitest";
import { getConversationBundles } from "../lib/data/repository";
import { processAiReplyForBundle } from "../lib/ai/chatbot";
import { draftReply } from "../lib/ai/openrouter";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("keeps a grounded reply in the audit log for human review even with auto-send enabled", async () => {
  vi.stubEnv("DATA_MODE", "mock");
  vi.stubEnv("WHATSAPP_MODE", "mock");
  vi.stubEnv("AI_AUTO_SEND_ENABLED", "true");
  vi.stubEnv("OPENROUTER_API_KEY", "");
  vi.stubEnv("AI_API_KEY", "");
  const [original] = await getConversationBundles();
  const bundle = structuredClone(original);
  bundle.conversation.aiMode = "auto";
  const result = await processAiReplyForBundle(bundle);
  expect(result.status).toBe("drafted");
  expect(result.aiRun.usageMetadata.articleId).toBe("booking");
});

it("passes the retrieved article to the optional model", async () => {
  vi.stubEnv("FAQ_DRAFT_MODE", "on");
  vi.stubEnv("DATA_MODE", "mock");
  vi.stubEnv("OPENROUTER_API_KEY", crypto.randomUUID());
  const fake = vi.fn().mockResolvedValue(new Response(JSON.stringify({
    choices: [{ message: { content: "Which day would suit you?" } }], usage: {}
  }), { status: 200 }));
  vi.stubGlobal("fetch", fake);
  const [bundle] = await getConversationBundles();
  const draft = await draftReply(bundle);
  const messages = JSON.parse(fake.mock.calls[0][1].body).messages;
  expect(messages.some((m: { content: string }) => m.content.includes("Approved article: A team member can arrange"))).toBe(true);
  expect(draft.reviewOnly).toBe(true);
  expect(draft.usageMetadata.articleId).toBe("booking");
});

it("preserves chatbot and inbox settings when opening a thread marks it as read", async () => {
  vi.stubEnv("DATA_MODE", "mock");
  const { PATCH } = await import("../app/api/conversations/[id]/route");
  const [bundle] = await getConversationBundles();
  const response = await PATCH(new Request("http://localhost/api/conversations", {
    method: "PATCH",
    body: JSON.stringify({ unreadCount: 0 })
  }), { params: Promise.resolve({ id: bundle.conversation.id }) });
  const { data } = await response.json();
  expect(response.status).toBe(200);
  expect(data.conversation).toMatchObject({ ...bundle.conversation, unreadCount: 0 });
});
