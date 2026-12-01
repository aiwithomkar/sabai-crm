import { NextResponse } from "next/server";
import { getConversationBundles } from "@/lib/data/repository";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    data: await getConversationBundles()
  });
}
