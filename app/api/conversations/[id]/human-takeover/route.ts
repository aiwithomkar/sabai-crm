import { NextResponse } from "next/server";
import { z } from "zod";
import { updateConversation } from "@/lib/data/repository";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const takeoverSchema = z.object({
  humanTakeover: z.boolean()
});

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const body = takeoverSchema.parse(await request.json());
  const bundle = await updateConversation(id, {
    humanTakeover: body.humanTakeover,
    aiMode: body.humanTakeover ? "off" : "auto",
    aiEnabled: !body.humanTakeover
  });

  if (!bundle) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  }

  return NextResponse.json({ data: bundle });
}
