import { NextResponse } from "next/server";
import { updateCampaignStatus } from "@/lib/data/repository";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const campaign = await updateCampaignStatus(id, "paused");
  if (!campaign) {
    return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
  }

  return NextResponse.json({ data: campaign });
}
