import { describe, expect, it } from "vitest";
import { parseWhatsAppWebhook } from "@/lib/whatsapp/webhook";

describe("WhatsApp webhook parser", () => {
  it("parses inbound text messages", () => {
    const result = parseWhatsAppWebhook({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              field: "messages",
              value: {
                contacts: [{ wa_id: "12025550199", profile: { name: "Test User" } }],
                messages: [
                  {
                    from: "12025550199",
                    id: "wamid.test.1",
                    timestamp: "1781594400",
                    type: "text",
                    text: { body: "Hello Sabaiya" }
                  }
                ]
              }
            }
          ]
        }
      ]
    });

    expect(result.inboundMessages).toHaveLength(1);
    expect(result.inboundMessages[0]).toMatchObject({
      whatsappMessageId: "wamid.test.1",
      waId: "12025550199",
      profileName: "Test User",
      body: "Hello Sabaiya",
      messageType: "text"
    });
  });

  it("marks opt-out inbound messages", () => {
    const result = parseWhatsAppWebhook({
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  {
                    from: "12025550199",
                    id: "wamid.test.stop",
                    timestamp: "1781594400",
                    type: "text",
                    text: { body: "STOP" }
                  }
                ]
              }
            }
          ]
        }
      ]
    });

    expect(result.inboundMessages[0]?.optOutReason).toBe("STOP");
  });

  it("marks inbound messages that should stop chatbot follow-up", () => {
    const result = parseWhatsAppWebhook({
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  {
                    from: "12025550199",
                    id: "wamid.test.not_interested",
                    timestamp: "1781594400",
                    type: "text",
                    text: { body: "No thanks, not interested" }
                  }
                ]
              }
            }
          ]
        }
      ]
    });

    expect(result.inboundMessages[0]?.optOutReason).toBeUndefined();
    expect(result.inboundMessages[0]?.aiStopReason).toBe("No thanks, not interested");
  });

  it("parses message status events", () => {
    const result = parseWhatsAppWebhook({
      entry: [
        {
          changes: [
            {
              value: {
                statuses: [
                  {
                    id: "wamid.test.2",
                    status: "delivered",
                    timestamp: "1781594400",
                    conversation: { id: "meta-conversation" },
                    pricing: { category: "utility" }
                  }
                ]
              }
            }
          ]
        }
      ]
    });

    expect(result.statusEvents).toHaveLength(1);
    expect(result.statusEvents[0]).toMatchObject({
      whatsappMessageId: "wamid.test.2",
      status: "delivered",
      conversationIdFromMeta: "meta-conversation",
      pricingCategory: "utility"
    });
  });
});
