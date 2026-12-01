import { NextResponse } from "next/server";
import { z } from "zod";
import { updateConversation } from "@/lib/data/repository";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const aiToggleSchema = z.object({
  aiEnabled: z.boolean(),
  aiMode: z.enum(["off", "draft", "auto"]).default("auto")
});

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const body = aiToggleSchema.parse(await request.json());
  const bundle = await updateConversation(id, {
    aiEnabled: body.aiEnabled,
    aiMode: body.aiEnabled ? body.aiMode : "off"
  });

  if (!bundle) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  }

  return NextResponse.json({ data: bundle });
}
