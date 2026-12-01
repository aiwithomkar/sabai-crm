import { NextResponse } from "next/server";
import { updateConversationStatus } from "@/lib/data/repository";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const bundle = await updateConversationStatus(id, "resolved");
  if (!bundle) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  }

  return NextResponse.json({ data: bundle });
}
