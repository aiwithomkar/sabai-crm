import { getServerEnv } from "@/lib/env/server";

type SendTextInput = {
  to: string;
  body: string;
};

type SendTemplateInput = {
  to: string;
  templateName: string;
  language: string;
  variables: Record<string, string>;
};

export async function sendWhatsAppText(input: SendTextInput) {
  const env = getServerEnv();

  if (env.WHATSAPP_MODE === "mock") {
    return {
      id: `wamid.mock.${crypto.randomUUID()}`,
      mode: "mock" as const
    };
  }

  if (!env.WHATSAPP_ACCESS_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) {
    throw new Error("WhatsApp production mode requires WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID.");
  }

  const response = await fetch(
    `https://graph.facebook.com/${env.WHATSAPP_GRAPH_API_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: input.to,
        type: "text",
        text: {
          preview_url: false,
          body: input.body
        }
      })
    }
  );

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result?.error?.message || "WhatsApp text send failed.");
  }

  return {
    id: result.messages?.[0]?.id as string,
    mode: "production" as const,
    raw: result
  };
}

export async function sendWhatsAppTemplate(input: SendTemplateInput) {
  const env = getServerEnv();

  if (env.WHATSAPP_MODE === "mock") {
    return {
      id: `wamid.mock.template.${crypto.randomUUID()}`,
      mode: "mock" as const
    };
  }

  if (!env.WHATSAPP_ACCESS_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) {
    throw new Error("WhatsApp production mode requires WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID.");
  }

  const parameters = Object.keys(input.variables)
    .sort()
    .map((key) => ({
      type: "text",
      text: input.variables[key]
    }));

  const response = await fetch(
    `https://graph.facebook.com/${env.WHATSAPP_GRAPH_API_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: input.to,
        type: "template",
        template: {
          name: input.templateName,
          language: {
            code: input.language
          },
          components: parameters.length
            ? [
                {
                  type: "body",
                  parameters
                }
              ]
            : undefined
        }
      })
    }
  );

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result?.error?.message || "WhatsApp template send failed.");
  }

  return {
    id: result.messages?.[0]?.id as string,
    mode: "production" as const,
    raw: result
  };
}
