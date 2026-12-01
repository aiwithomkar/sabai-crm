import Link from "next/link";
import {
  BarChart3,
  Bot,
  ContactRound,
  Inbox,
  Megaphone,
  MessageSquareText,
  Settings,
  ShieldCheck
} from "lucide-react";
import { getAppSettings } from "@/lib/data/repository";
import { getOperationalMode } from "@/lib/env/server";

const navItems = [
  { href: "/inbox", label: "Inbox", icon: Inbox },
  { href: "/contacts", label: "Contacts", icon: ContactRound },
  { href: "/campaigns", label: "Campaigns", icon: Megaphone },
  { href: "/templates", label: "Templates", icon: MessageSquareText },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings }
];

export async function AppShell({ children }: { children: React.ReactNode }) {
  const mode = getOperationalMode();
  const appSettings = await getAppSettings();
  const chatbotLive = mode.aiAutoSendEnabled && appSettings.chatbotActive;

  return (
    <div className="h-screen overflow-hidden bg-[#0b141a] text-[#e9edef]">
      <header className="flex h-14 items-center justify-between border-b border-[#26333b] bg-[#111b21] px-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#00a884] text-[#061a14]">
            <Bot size={18} aria-hidden="true" />
          </div>
          <div>
            <div className="text-sm font-semibold text-[#f0f2f5]">Sabaiya WhatsApp CRM</div>
            <div className="text-xs text-[#8696a0]">Shared inbox, WhatsApp chatbot, templates, campaigns</div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 font-medium ${
              chatbotLive
                ? "border-[#00a884]/35 bg-[#063b30] text-[#58f2c2]"
                : "border-[#f3c04e]/40 bg-[#3d3012] text-[#ffd279]"
            }`}
          >
            <Bot size={14} aria-hidden="true" />
            {chatbotLive ? "Chatbot active" : "Chatbot paused"}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#00a884]/35 bg-[#063b30] px-3 py-1 font-medium text-[#58f2c2]">
            <ShieldCheck size={14} aria-hidden="true" />
            {mode.whatsappMode === "mock" ? "Mock WhatsApp" : "Production WhatsApp"}
          </span>
          <span className="hidden rounded-full border border-[#2a3942] bg-[#202c33] px-3 py-1 text-[#c5cfd4] sm:inline-flex">
            AI: {mode.aiProvider} / {mode.aiModel}
          </span>
        </div>
      </header>
      <div className="grid h-[calc(100dvh-56px)] min-h-0 grid-cols-[58px_1fr] overflow-hidden">
        <aside className="overflow-y-auto border-r border-[#26333b] bg-[#111b21] px-2 py-3">
          <nav className="flex flex-col items-center gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  className="focus-ring flex h-10 w-10 items-center justify-center rounded-full text-[#aebac1] transition hover:bg-[#202c33] hover:text-[#25d366]"
                  href={item.href}
                  title={item.label}
                  aria-label={item.label}
                >
                  <Icon size={20} aria-hidden="true" />
                </Link>
              );
            })}
          </nav>
        </aside>
        <main className="min-h-0 min-w-0 overflow-hidden">{children}</main>
      </div>
    </div>
  );
}
