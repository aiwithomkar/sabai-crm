import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppSettings, updateAppSettings } from "@/lib/data/repository";

const chatbotSettingsSchema = z.object({
  chatbotActive: z.boolean()
});

export async function GET() {
  const settings = await getAppSettings();
  return NextResponse.json({ data: settings });
}

export async function PATCH(request: Request) {
  const body = chatbotSettingsSchema.parse(await request.json());
  const settings = await updateAppSettings({
    chatbotActive: body.chatbotActive,
    updatedBy: "settings-ui"
  });

  return NextResponse.json({ data: settings });
}
