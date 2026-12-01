import { NextResponse } from "next/server";
import { z } from "zod";
import { processAiReplyForBundle } from "@/lib/ai/chatbot";
import { getConversationBundle } from "@/lib/data/repository";

const processSchema = z.object({
  conversationId: z.string().min(1)
});

export async function POST(request: Request) {
  const body = processSchema.parse(await request.json());
  const bundle = await getConversationBundle(body.conversationId);
  if (!bundle) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  }

  const result = await processAiReplyForBundle(bundle);
  if (result.status === "blocked") {
    return NextResponse.json({ error: result.error || result.policy.reason, data: result }, { status: 409 });
  }

  return NextResponse.json({ data: result });
}
