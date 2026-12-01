import { NextResponse } from "next/server";
import { getCampaigns, getTemplates, updateCampaignStatus } from "@/lib/data/repository";
import { evaluateCampaignLaunch } from "@/lib/policy/whatsapp";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const [campaigns, templates] = await Promise.all([getCampaigns(), getTemplates()]);
  const existingCampaign = campaigns.find((item) => item.id === id);
  if (!existingCampaign) {
    return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
  }

  const template = templates.find((item) => item.id === existingCampaign.templateId);
  const policy = evaluateCampaignLaunch(existingCampaign, template);
  if (!policy.allowed) {
    return NextResponse.json({ error: policy.message, policy }, { status: 409 });
  }

  const campaign = await updateCampaignStatus(id, "scheduled");
  if (!campaign) {
    return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
  }

  return NextResponse.json({ data: campaign, policy });
}
