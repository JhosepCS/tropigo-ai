import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiGuardRole, OPS_ROLES } from "@/lib/auth/guard";

export async function POST(req: NextRequest) {
  try {
    const denied = await apiGuardRole(OPS_ROLES);
    if (denied) return denied;

    const { conversationId, status } = await req.json();
    const updated = await prisma.conversation.update({
      where: { id: conversationId },
      data: { status },
    });
    return NextResponse.json({ success: true, conversation: updated });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
