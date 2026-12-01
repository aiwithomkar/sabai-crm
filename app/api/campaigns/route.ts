import { NextResponse } from "next/server";
import { z } from "zod";
import { createCampaign, getCampaigns } from "@/lib/data/repository";

export const dynamic = "force-dynamic";

const campaignSchema = z.object({
  name: z.string().min(1),
  templateId: z.string().min(1),
  segmentDefinition: z.string().min(1)
});

export async function GET() {
  return NextResponse.json({ data: await getCampaigns() });
}

export async function POST(request: Request) {
  const body = campaignSchema.parse(await request.json());
  return NextResponse.json({ data: await createCampaign(body) }, { status: 201 });
}
