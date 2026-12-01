import { NextResponse } from "next/server";
import { z } from "zod";
import { addNote } from "@/lib/data/repository";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const noteSchema = z.object({
  body: z.string().min(1)
});

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const body = noteSchema.parse(await request.json());
  const note = await addNote(id, body.body);
  if (!note) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  }

  return NextResponse.json({ data: note });
}
