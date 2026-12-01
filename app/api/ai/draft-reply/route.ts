import { NextResponse } from "next/server";
import { z } from "zod";
import { processAiReplyForBundle } from "@/lib/ai/chatbot";
import { getConversationBundle } from "@/lib/data/repository";

const draftSchema = z.object({
  conversationId: z.string().min(1)
});

export async function POST(request: Request) {
  const body = draftSchema.parse(await request.json());
  const bundle = await getConversationBundle(body.conversationId);
  if (!bundle) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  }

  const result = await processAiReplyForBundle(bundle, { forceDraft: true });
  if (result.status === "blocked") {
    return NextResponse.json({ error: result.policy.reason, policy: result.policy, aiRun: result.aiRun }, { status: 409 });
  }

  return NextResponse.json({
    data: {
      draft: result.draft,
      usedFallback: result.usedFallback,
      aiRun: result.aiRun
    }
  });
}
