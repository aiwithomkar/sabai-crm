import { NextResponse } from "next/server";
import { z } from "zod";
import { getConversationBundle, updateContact, updateConversation } from "@/lib/data/repository";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  status: z.enum(["open", "pending", "resolved", "spam"]).optional(),
  priority: z.enum(["low", "normal", "high"]).optional(),
  assignedUserId: z.string().optional(),
  aiEnabled: z.boolean().optional(),
  aiMode: z.enum(["off", "draft", "auto"]).optional(),
  humanTakeover: z.boolean().optional(),
  unreadCount: z.number().int().min(0).optional(),
  contact: z
    .object({
      displayName: z.string().min(1).optional(),
      email: z.string().email().optional().or(z.literal("")),
      city: z.string().optional(),
      businessName: z.string().optional(),
      businessType: z.string().optional(),
      painPoint: z.string().optional(),
      serviceInterest: z.string().optional(),
      urgency: z.string().optional(),
      preferredContact: z.string().optional(),
      preferredCallSlot: z.string().optional(),
      conversationSummary: z.string().optional(),
      handoffStatus: z.enum(["not_ready", "needs_contact", "ready", "notified"]).optional(),
      handoffReason: z.string().optional(),
      leadStage: z.enum(["new", "qualified", "interested", "booked", "won", "lost"]).optional(),
      leadScore: z.number().min(0).max(100).optional(),
      optedInMarketing: z.boolean().optional(),
      optedInUtility: z.boolean().optional()
    })
    .optional()
});

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const bundle = await getConversationBundle(id);
  if (!bundle) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  }

  return NextResponse.json({ data: bundle });
}

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const body = patchSchema.parse(await request.json());
  const bundle = await getConversationBundle(id);
  if (!bundle) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  }

  if (body.contact) {
    await updateContact(bundle.contact.id, body.contact);
  }

  const conversationPatch = {
    status: body.status,
    priority: body.priority,
    assignedUserId: body.assignedUserId,
    aiEnabled: body.aiEnabled,
    aiMode: body.aiMode,
    humanTakeover: body.humanTakeover,
    unreadCount: body.unreadCount
  };

  if (body.contact?.leadStage === "lost") {
    conversationPatch.aiEnabled = false;
    conversationPatch.aiMode = "off";
  }

  const next = await updateConversation(id, conversationPatch);

  return NextResponse.json({ data: next });
}
