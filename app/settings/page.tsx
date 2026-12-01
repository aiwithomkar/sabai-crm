import { Bot, CalendarCheck, Database, ExternalLink, KeyRound, Link2, ListChecks, ShieldCheck, Smartphone } from "lucide-react";
import { ChatbotGlobalToggle } from "@/components/chatbot-global-toggle";
import { StatusPill } from "@/components/status-pill";
import { getAppSettings } from "@/lib/data/repository";
import { getOperationalMode } from "@/lib/env/server";
import { officialWhatsAppSafetyLinks, weeklyWhatsAppHealthChecklist } from "@/lib/policy/whatsapp";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const mode = getOperationalMode();
  const appSettings = await getAppSettings();
  const callbackPath = "/api/webhooks/whatsapp";
  const productionGates: Array<{ label: string; ready: boolean; Icon: typeof Bot }> = [
    { label: "InsForge project access", ready: false, Icon: Database },
    { label: "Meta test credentials", ready: false, Icon: KeyRound },
    { label: "Webhook public URL", ready: false, Icon: Link2 },
    { label: "Chatbot prompt configured", ready: true, Icon: Bot },
    { label: "Chatbot auto-reply explicitly enabled", ready: mode.aiAutoSendEnabled, Icon: Bot },
    { label: "Official WhatsApp API only", ready: mode.whatsappMode === "production", Icon: Smartphone }
  ];

  return (
    <section className="wa-page scrollbar-thin">
      <div className="mb-4">
        <h1 className="wa-title">Settings</h1>
        <p className="wa-subtle text-sm">Environment, webhook, AI, and production-readiness state.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChatbotGlobalToggle initialSettings={appSettings} environmentAutoSendEnabled={mode.aiAutoSendEnabled} />

        <article className="wa-card p-4">
          <div className="mb-3 flex items-center gap-2">
            <Smartphone size={18} className="text-[#00a884]" aria-hidden="true" />
            <h2 className="font-semibold text-[#f0f2f5]">WhatsApp</h2>
            <StatusPill tone={mode.whatsappMode === "mock" ? "gold" : "green"}>{mode.whatsappMode}</StatusPill>
          </div>
          <div className="space-y-3 text-sm">
            <div className="wa-muted-card p-3">
              <div className="text-xs text-[#8696a0]">Meta callback path</div>
              <div className="mt-1 font-mono text-sm">{callbackPath}</div>
            </div>
            <div className="wa-muted-card p-3">
              <div className="text-xs text-[#8696a0]">Local mock verify token</div>
              <div className="mt-1 font-mono text-sm">mock_verify_token</div>
            </div>
          </div>
        </article>

        <article className="wa-card p-4">
          <div className="mb-3 flex items-center gap-2">
            <Bot size={18} className="text-[#00a884]" aria-hidden="true" />
            <h2 className="font-semibold text-[#f0f2f5]">AI</h2>
            <StatusPill tone={mode.hasOpenRouterKey ? "green" : "gold"}>
              {mode.hasOpenRouterKey ? "key present" : "fallback reply logic"}
            </StatusPill>
          </div>
          <div className="space-y-3 text-sm">
            <div className="wa-muted-card p-3">
              <div className="text-xs text-[#8696a0]">Provider</div>
              <div className="mt-1 font-semibold">{mode.aiProvider}</div>
            </div>
            <div className="wa-muted-card p-3">
              <div className="text-xs text-[#8696a0]">Model</div>
              <div className="mt-1 font-mono text-sm">{mode.aiModel}</div>
            </div>
            <div className="wa-muted-card p-3">
              <div className="text-xs text-[#8696a0]">Auto-send gate</div>
              <div className="mt-1 font-semibold">{mode.aiAutoSendEnabled ? "enabled" : "disabled, no live chatbot sends"}</div>
            </div>
          </div>
        </article>

        <article className="wa-card p-4">
          <div className="mb-3 flex items-center gap-2">
            <Database size={18} className="text-[#00a884]" aria-hidden="true" />
            <h2 className="font-semibold text-[#f0f2f5]">InsForge</h2>
            <StatusPill tone={mode.hasInsForgePublicEnv ? "green" : "red"}>
              {mode.hasInsForgePublicEnv ? "public env set" : "link blocked"}
            </StatusPill>
          </div>
          <p className="text-sm leading-6 text-[#8696a0]">
            The app reads live configuration from server-side environment variables. Database and webhook changes should continue to go through
            migrations and reviewed settings, not client-side code.
          </p>
        </article>

        <article className="wa-card p-4">
          <div className="mb-3 flex items-center gap-2">
            <ShieldCheck size={18} className="text-[#00a884]" aria-hidden="true" />
            <h2 className="font-semibold text-[#f0f2f5]">Production Gates</h2>
          </div>
          <div className="grid gap-2 text-sm">
            {productionGates.map(({ label, ready, Icon }) => {
              return (
                <div key={label} className="wa-muted-card flex items-center justify-between p-3">
                  <span className="inline-flex items-center gap-2">
                    <Icon size={15} aria-hidden="true" />
                    {label}
                  </span>
                  <StatusPill tone={ready ? "green" : "gold"}>{ready ? "ready" : "pending"}</StatusPill>
                </div>
              );
            })}
          </div>
        </article>
      </div>

      <article className="wa-card mt-4 p-4">
        <div className="mb-3 flex items-center gap-2">
          <CalendarCheck size={18} className="text-[#00a884]" aria-hidden="true" />
          <h2 className="font-semibold text-[#f0f2f5]">Weekly Meta Health Check</h2>
          <StatusPill tone="gold">manual</StatusPill>
        </div>
        <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-2 text-sm">
            {weeklyWhatsAppHealthChecklist.map((item, index) => (
              <div key={item} className="wa-muted-card flex items-start gap-3 p-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#063b30] text-xs font-semibold text-[#58f2c2]">
                  {index + 1}
                </div>
                <div className="leading-5 text-[#d1d7db]">{item}</div>
              </div>
            ))}
          </div>
          <div className="wa-muted-card p-3">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <ListChecks size={16} aria-hidden="true" />
              Official places to check
            </div>
            <div className="space-y-3">
              {officialWhatsAppSafetyLinks.map((link) => (
                <a
                  key={link.href}
                  className="focus-ring block rounded-lg border border-[#2a3942] bg-[#111b21] p-3 text-sm hover:border-[#3b4d56]"
                  href={link.href}
                  rel="noreferrer"
                  target="_blank"
                >
                  <span className="inline-flex items-center gap-2 font-medium text-[#e9edef]">
                    {link.label}
                    <ExternalLink size={13} aria-hidden="true" />
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-[#8696a0]">{link.description}</span>
                </a>
              ))}
            </div>
          </div>
        </div>
      </article>
    </section>
  );
}
