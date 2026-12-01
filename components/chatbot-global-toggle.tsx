"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bot, Loader2, PauseCircle, PlayCircle } from "lucide-react";
import { StatusPill } from "@/components/status-pill";
import type { AppSettings } from "@/lib/types";

type ChatbotGlobalToggleProps = {
  initialSettings: AppSettings;
  environmentAutoSendEnabled: boolean;
};

export function ChatbotGlobalToggle({ initialSettings, environmentAutoSendEnabled }: ChatbotGlobalToggleProps) {
  const router = useRouter();
  const [settings, setSettings] = useState(initialSettings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  async function toggleChatbot() {
    setBusy(true);
    setError(undefined);
    const nextActive = !settings.chatbotActive;

    try {
      const response = await fetch("/api/settings/chatbot", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatbotActive: nextActive })
      });
      const payload = (await response.json()) as { data?: AppSettings; error?: string };

      if (!response.ok || !payload.data) {
        throw new Error(payload.error || "Could not update chatbot status.");
      }

      setSettings(payload.data);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update chatbot status.");
    } finally {
      setBusy(false);
    }
  }

  const active = settings.chatbotActive;
  const fullyLive = active && environmentAutoSendEnabled;

  return (
    <article className="wa-card p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Bot size={18} className={fullyLive ? "text-[#00a884]" : "text-[#ffd279]"} aria-hidden="true" />
        <h2 className="font-semibold text-[#f0f2f5]">Global Chatbot</h2>
        <StatusPill tone={fullyLive ? "green" : "gold"}>{fullyLive ? "active" : "paused"}</StatusPill>
      </div>

      <div className="rounded-2xl border border-[#2a3942] bg-[#202c33] p-4">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#f0f2f5]">
              {active ? "Chatbot can auto-reply" : "Chatbot auto-replies are paused"}
            </div>
            <p className="mt-1 text-xs leading-5 text-[#8696a0]">
              This controls automatic AI replies from WhatsApp webhooks. Manual freeform replies, templates, and AI drafts remain available.
            </p>
          </div>
          <button
            aria-checked={active}
            aria-label="Toggle global chatbot"
            className={`focus-ring relative h-8 w-14 shrink-0 rounded-full border transition ${
              active ? "border-[#00a884] bg-[#00a884]" : "border-[#3b4d56] bg-[#111b21]"
            }`}
            disabled={busy}
            onClick={toggleChatbot}
            role="switch"
            type="button"
          >
            <span
              className={`absolute top-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#e9edef] text-[#111b21] shadow transition ${
                active ? "left-7" : "left-1"
              }`}
            >
              {busy ? (
                <Loader2 size={13} className="animate-spin" aria-hidden="true" />
              ) : active ? (
                <PlayCircle size={13} aria-hidden="true" />
              ) : (
                <PauseCircle size={13} aria-hidden="true" />
              )}
            </span>
          </button>
        </div>

        {!environmentAutoSendEnabled && (
          <div className="mt-3 rounded-xl border border-[#f3c04e]/35 bg-[#3d3012] px-3 py-2 text-xs leading-5 text-[#ffd279]">
            The environment auto-send gate is off, so live automatic replies are disabled even if this switch is active.
          </div>
        )}

        {settings.updatedAt && (
          <div className="mt-3 text-[11px] text-[#8696a0]">Last changed {new Date(settings.updatedAt).toLocaleString("en-IN")}</div>
        )}

        {error && <div className="mt-3 text-xs text-[#ffb4ac]">{error}</div>}
      </div>
    </article>
  );
}
