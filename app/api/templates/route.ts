import { NextResponse } from "next/server";
import { getTemplates } from "@/lib/data/repository";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ data: await getTemplates() });
}
