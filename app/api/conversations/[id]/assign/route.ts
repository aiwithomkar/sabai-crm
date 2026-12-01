import { NextResponse } from "next/server";
import { z } from "zod";
import { updateConversation } from "@/lib/data/repository";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const assignSchema = z.object({
  assignedUserId: z.string().min(1)
});

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const body = assignSchema.parse(await request.json());
  const bundle = await updateConversation(id, { assignedUserId: body.assignedUserId });
  if (!bundle) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  }

  return NextResponse.json({ data: bundle });
}
