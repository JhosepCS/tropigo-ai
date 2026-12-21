import { redirect } from "next/navigation";
import { Sidebar } from "@/components/sidebar";
import { Topbar } from "@/components/dashboard/topbar";
import { PageGuide } from "@/components/dashboard/page-guide";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const DASHBOARD_ROLES = ["SUPERADMIN", "ADMIN", "DISPATCHER", "OPERATOR"];

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session?.userId || !DASHBOARD_ROLES.includes(session.role)) {
    redirect("/crm/login?from=/dashboard");
  }

  const [business, wpChannel, webChannel, pendingOrders, pendingHuman] =
    await Promise.all([
      prisma.businessProfile.findFirst(),
      prisma.channel.findUnique({ where: { type: "whatsapp" } }),
      prisma.channel.findUnique({ where: { type: "webchat" } }),
      prisma.order.count({ where: { status: "RECIBIDO" } }),
      prisma.conversation.count({ where: { status: "HUMAN_TAKEOVER" } }),
    ]);

  const isWpConnected = wpChannel?.status === "connected";
  const isWebConnected = webChannel?.status === "connected";
  const businessName = business?.name || "TropiGO Ivirgarzama";

  return (
    <div className="flex h-dvh overflow-hidden bg-[#FBF7F1] text-[#1E1620] transition-colors duration-200 dark:bg-[#140D17] dark:text-slate-100">
      <Sidebar
        businessName={businessName}
        pendingOrdersCount={pendingOrders}
        unreadCount={pendingHuman}
        userName={session?.name || "Operador Central"}
        userRole={session?.role || "ADMIN"}
      />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden">
        <Topbar
          businessName={businessName}
          isWpConnected={isWpConnected}
          isWebConnected={isWebConnected}
          initialAssistantEnabled={business?.assistantEnabled ?? true}
        />

        <main className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col gap-5 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <PageGuide />
          {children}
        </main>
      </div>
    </div>
  );
}
