"use client";

import { useState } from "react";

type Suggestion = { text: string; article?: string };

export function DraftAssistant({ conversationId, disabled, hasText, onUse }: {
  conversationId: string; disabled: boolean; hasText: boolean; onUse: (text: string) => void;
}) {
  const [draft, setDraft] = useState<Suggestion>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function suggest() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/ai/draft-reply", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to prepare a draft.");
      setDraft({ text: result.data.draft, article: result.data.aiRun.usageMetadata?.articleId });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Draft unavailable.");
    } finally { setBusy(false); }
  }

  return <div className="mb-2 text-xs text-[#aebac1]" aria-live="polite">
    {draft && <div className="mb-2 rounded-lg border border-[#345149] bg-[#182a26] p-3">
      <strong className="text-[#8ee3c7]">Draft for review</strong>
      {draft.article && <span className="ml-2">FAQ source · {draft.article}</span>}
      <p className="my-2 text-sm text-[#e9edef]">{draft.text}</p>
      <button disabled={disabled || hasText} onClick={() => { onUse(draft.text); setDraft(undefined); }}
        className="focus-ring font-semibold text-[#8ee3c7] disabled:opacity-40">Use in reply</button>
      <button onClick={() => setDraft(undefined)} className="focus-ring ml-4">Dismiss</button>
    </div>}
    {!draft && <button onClick={suggest} disabled={disabled || busy} className="focus-ring font-semibold text-[#8ee3c7] disabled:opacity-40">
      {busy ? "Preparing draft…" : "Suggest a reply"}
    </button>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
