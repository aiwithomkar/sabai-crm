"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  MessageSquarePlus,
  PauseCircle,
  Search,
  Send,
  ShieldAlert,
  UserCheck,
  UserRoundCheck
} from "lucide-react";
import { DraftAssistant } from "./draft-assistant";
import { StatusPill } from "@/components/status-pill";
import { createInsForgeClient } from "@/lib/insforge/client";
import { evaluateAiReply, evaluateFreeformSend, evaluateTemplateSend } from "@/lib/policy/whatsapp";
import type { ConversationBundle, Message, Template, User } from "@/lib/types";

type InboxClientProps = {
  initialBundles: ConversationBundle[];
  templates: Template[];
  users: User[];
};

type RealtimeStatus = "disabled" | "connecting" | "connected" | "reconnecting" | "offline" | "error";

type CrmRealtimePayload = {
  meta?: {
    channel?: string;
  };
  type?: string;
  conversationId?: string;
  contactId?: string;
  messageId?: string;
};

const DISPLAY_TIME_ZONE = "Asia/Kolkata";

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: DISPLAY_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "short"
  }).format(new Date(value));
}

function formatClock(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: DISPLAY_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function formatListTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: DISPLAY_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function formatDay(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: DISPLAY_TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(new Date(value));
}

function formatTokenCount(value: number) {
  return new Intl.NumberFormat("en-IN").format(Math.round(value || 0));
}

function formatCostUsd(value: number) {
  const amount = Number(value || 0);

  if (amount === 0) {
    return "$0.000000";
  }

  if (amount < 0.000001) {
    return "<$0.000001";
  }

  if (amount < 0.01) {
    return `$${amount.toFixed(6)}`;
  }

  if (amount < 1) {
    return `$${amount.toFixed(4)}`;
  }

  return `$${amount.toFixed(2)}`;
}

function formatUsageBasis(usage: ConversationBundle["aiUsage"]) {
  if (usage.runCount === 0) {
    return "No AI runs yet";
  }

  if (usage.estimatedCostRunCount > 0) {
    return "Includes estimate";
  }

  if (usage.providerCostRunCount > 0) {
    return "Provider cost";
  }

  return "No charged run";
}

function isSameDay(left: string, right: string) {
  return new Date(left).toDateString() === new Date(right).toDateString();
}

function messageTone(message: Message) {
  if (message.direction === "inbound") {
    return "border-[#26343c] bg-[#202c33] text-[#e9edef]";
  }

  if (message.senderType === "ai") {
    return "border-[#0b604f] bg-[#005c4b] text-[#f0f2f5]";
  }

  if (message.senderType === "campaign" || message.messageType === "template") {
    return "border-[#0b604f] bg-[#075e54] text-[#f0f2f5]";
  }

  return "border-[#0b604f] bg-[#005c4b] text-[#f0f2f5]";
}

function messageMetaTone(message: Message) {
  if (message.senderType === "campaign" || message.messageType === "template") {
    return "text-[#c7d9d4]";
  }

  if (message.direction === "inbound") {
    return "text-[#aebac1]";
  }

  return "text-[#d7e5e0]";
}

function messageActorLabel(message: Message) {
  if (message.direction === "inbound") {
    return "Customer";
  }

  if (message.messageType === "template" || message.senderType === "campaign") {
    return "Template";
  }

  if (message.senderType === "ai") {
    return "Chatbot";
  }

  if (message.senderType === "human") {
    return "You";
  }

  return "System";
}

function outboundStatusIcon(message: Message) {
  const status = String(message.status || "").toLowerCase();
  const className = status === "read" ? "text-[#53bdeb]" : status === "failed" ? "text-[#ff9c96]" : "text-[#aebac1]";

  if (status === "queued" || status === "pending" || status === "sending") {
    return <Clock size={13} className={className} aria-label="Pending" />;
  }

  if (status === "sent") {
    return <Check size={13} className={className} aria-label="Sent" />;
  }

  return <CheckCheck size={13} className={className} aria-label={status === "read" ? "Read" : "Delivered"} />;
}

function sortBundlesByRecent(items: ConversationBundle[]) {
  return items.slice().sort((left, right) => {
    return new Date(right.conversation.lastMessageAt).getTime() - new Date(left.conversation.lastMessageAt).getTime();
  });
}

function objectRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : undefined;
}

function normalizeRealtimePayload(message: unknown): CrmRealtimePayload {
  const record = objectRecord(message);
  if (!record) {
    return {};
  }

  const body = objectRecord(record.payload) || record;
  const meta = objectRecord(record.meta);
  const conversationId = typeof body.conversationId === "string" ? body.conversationId : undefined;
  const contactId = typeof body.contactId === "string" ? body.contactId : undefined;
  const messageId = typeof body.messageId === "string" ? body.messageId : undefined;
  const type = typeof body.type === "string" ? body.type : undefined;
  const channel = typeof meta?.channel === "string" ? meta.channel : undefined;

  return {
    meta: channel ? { channel } : undefined,
    type,
    conversationId,
    contactId,
    messageId
  };
}

function realtimeStatusLabel(status: RealtimeStatus) {
  if (status === "connected") {
    return "Live";
  }

  if (status === "connecting") {
    return "Connecting";
  }

  if (status === "reconnecting") {
    return "Reconnecting";
  }

  if (status === "offline") {
    return "Offline";
  }

  if (status === "error") {
    return "Live issue";
  }

  return "Live off";
}

function realtimeStatusClass(status: RealtimeStatus) {
  if (status === "connected") {
    return "border-[#00a884]/40 bg-[#063b30] text-[#58f2c2]";
  }

  if (status === "connecting" || status === "reconnecting") {
    return "border-[#f3c04e]/45 bg-[#3d3012] text-[#ffd46b]";
  }

  if (status === "error" || status === "offline") {
    return "border-[#ff7b72]/45 bg-[#3a1d1d] text-[#ff9c96]";
  }

  return "border-[#3b4a51] bg-[#202c33] text-[#c5cfd4]";
}

const HIDDEN_TEST_PHONES = new Set<string>();

function shouldHideInboxBundle(bundle: ConversationBundle) {
  const name = bundle.contact.displayName.toLowerCase();
  const phone = bundle.contact.phoneE164.replace(/\s+/g, "");

  return name.includes("deploy test contact") || name.includes("local test contact") || HIDDEN_TEST_PHONES.has(phone);
}

function contactInitials(name: string, fallback: string) {
  const source = name.trim() || fallback.trim() || "?";
  const parts = source.split(/\s+/).filter(Boolean);

  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }

  return source.slice(0, 2).toUpperCase();
}

export function InboxClient({ initialBundles, templates, users }: InboxClientProps) {
  const [bundles, setBundles] = useState(initialBundles);
  const [selectedId, setSelectedId] = useState(initialBundles[0]?.conversation.id);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "needs_reply" | "chatbot" | "human">("all");
  const [composers, setComposers] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [selectedTemplateId, setSelectedTemplateId] = useState(templates[0]?.id || "");
  const [templateVars, setTemplateVars] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | undefined>();
  const [notice, setNotice] = useState<string | undefined>();
  const [composerMode, setComposerMode] = useState<"reply" | "template">("reply");
  const [sideTab, setSideTab] = useState<"lead" | "chatbot" | "notes">("lead");
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [isProfileCollapsed, setIsProfileCollapsed] = useState(false);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>("disabled");

  const visibleBundles = useMemo(() => bundles.filter((bundle) => !shouldHideInboxBundle(bundle)), [bundles]);
  const selected = visibleBundles.find((bundle) => bundle.conversation.id === selectedId) || visibleBundles[0];
  const threadId = selected?.conversation.id;
  const composer = threadId ? composers[threadId] ?? "" : "";
  function setComposer(text: string) {
    if (threadId) setComposers(current => ({ ...current, [threadId]: text }));
  }
  const messageScrollRef = useRef<HTMLDivElement | null>(null);
  const isPinnedToBottomRef = useRef(true);
  const lastAutoScrolledConversationRef = useRef<string | undefined>(undefined);
  const listRefreshTimerRef = useRef<number | undefined>(undefined);
  const conversationRefreshTimersRef = useRef<Record<string, number>>({});
  const selectedTemplate = templates.find((template) => template.id === selectedTemplateId);
  const freeformPolicy = selected ? evaluateFreeformSend(selected.contact) : undefined;
  const aiPolicy = selected ? evaluateAiReply(selected.conversation, selected.contact) : undefined;
  const templatePolicy =
    selected && selectedTemplate ? evaluateTemplateSend(selected.contact, selectedTemplate.category) : undefined;

  const filteredBundles = useMemo(() => {
    return visibleBundles.filter((bundle) => {
      const searchable = `${bundle.contact.displayName} ${bundle.contact.phoneE164} ${bundle.conversation.lastMessagePreview}`.toLowerCase();
      const matchesQuery = searchable.includes(query.toLowerCase());
      const matchesFilter =
        filter === "all" ||
        (filter === "needs_reply" && bundle.conversation.status === "open" && bundle.conversation.unreadCount > 0) ||
        (filter === "chatbot" && bundle.conversation.aiEnabled && !bundle.conversation.humanTakeover) ||
        (filter === "human" && (bundle.conversation.humanTakeover || !bundle.conversation.aiEnabled));
      return matchesQuery && matchesFilter;
    });
  }, [filter, query, visibleBundles]);

  const selectedConversationId = selected?.conversation.id;
  const selectedMessageCount = selected?.messages.length || 0;
  const selectedUnreadCount = selected?.conversation.unreadCount || 0;

  useEffect(() => {
    return () => {
      if (listRefreshTimerRef.current) {
        window.clearTimeout(listRefreshTimerRef.current);
      }

      Object.values(conversationRefreshTimersRef.current).forEach((timer) => window.clearTimeout(timer));
      conversationRefreshTimersRef.current = {};
    };
  }, []);

  async function refreshConversations() {
    const response = await fetch("/api/conversations", { cache: "no-store" });
    if (!response.ok) {
      return;
    }

    const { data } = (await response.json()) as { data: ConversationBundle[] };
    setBundles(sortBundlesByRecent(data));
  }

  async function refreshConversation(id: string) {
    const response = await fetch(`/api/conversations/${id}`, { cache: "no-store" });
    if (!response.ok) {
      return;
    }
    const { data } = (await response.json()) as { data: ConversationBundle };
    setBundles((current) => {
      const exists = current.some((bundle) => bundle.conversation.id === id);
      const next = exists
        ? current.map((bundle) => (bundle.conversation.id === id ? data : bundle))
        : [data, ...current];

      return sortBundlesByRecent(next);
    });
  }

  function scheduleConversationListRefresh() {
    if (listRefreshTimerRef.current) {
      window.clearTimeout(listRefreshTimerRef.current);
    }

    listRefreshTimerRef.current = window.setTimeout(() => {
      listRefreshTimerRef.current = undefined;
      void refreshConversations();
    }, 180);
  }

  function scheduleConversationRefresh(id: string) {
    const currentTimer = conversationRefreshTimersRef.current[id];

    if (currentTimer) {
      window.clearTimeout(currentTimer);
    }

    conversationRefreshTimersRef.current[id] = window.setTimeout(() => {
      delete conversationRefreshTimersRef.current[id];
      void refreshConversation(id);
    }, 160);
  }

  function updatePinnedState() {
    const scrollElement = messageScrollRef.current;
    if (!scrollElement) {
      return;
    }

    const distanceFromBottom = scrollElement.scrollHeight - scrollElement.scrollTop - scrollElement.clientHeight;
    const isNearBottom = distanceFromBottom < 96;
    isPinnedToBottomRef.current = isNearBottom;
    setShowJumpToLatest((current) => (current === !isNearBottom ? current : !isNearBottom));
  }

  function scrollToLatest(behavior: ScrollBehavior = "smooth") {
    const scrollElement = messageScrollRef.current;
    if (!scrollElement) {
      return;
    }

    scrollElement.scrollTo({ top: scrollElement.scrollHeight, behavior });
    isPinnedToBottomRef.current = true;
    setShowJumpToLatest(false);
  }

  useEffect(() => {
    if (!selectedConversationId) {
      return;
    }

    const isNewConversation = lastAutoScrolledConversationRef.current !== selectedConversationId;
    if (isNewConversation) {
      lastAutoScrolledConversationRef.current = selectedConversationId;
      isPinnedToBottomRef.current = true;
      setShowJumpToLatest(false);
    }

    if (!isNewConversation && !isPinnedToBottomRef.current) {
      setShowJumpToLatest(true);
      return;
    }

    const animationFrame = window.requestAnimationFrame(() => {
      scrollToLatest(isNewConversation ? "auto" : "smooth");
    });

    return () => window.cancelAnimationFrame(animationFrame);
  }, [selectedConversationId, selectedMessageCount]);

  useEffect(() => {
    if (!selectedConversationId || selectedUnreadCount === 0) {
      return;
    }

    let isActive = true;
    const optimisticTimer = window.setTimeout(() => {
      if (!isActive) {
        return;
      }

      setBundles((current) =>
        current.map((bundle) =>
          bundle.conversation.id === selectedConversationId
            ? { ...bundle, conversation: { ...bundle.conversation, unreadCount: 0 } }
            : bundle
        )
      );
    }, 0);

    fetch(`/api/conversations/${selectedConversationId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ unreadCount: 0 })
    })
      .then((response) => (response.ok ? response.json() : undefined))
      .then((payload: { data?: ConversationBundle } | undefined) => {
        if (!isActive || !payload?.data) {
          return;
        }

        setBundles((current) =>
          current.map((bundle) => (bundle.conversation.id === selectedConversationId ? payload.data! : bundle))
        );
      })
      .catch(() => {
        if (isActive) {
          void refreshConversation(selectedConversationId);
        }
      });

    return () => {
      isActive = false;
      window.clearTimeout(optimisticTimer);
    };
  }, [selectedConversationId, selectedUnreadCount]);

  useEffect(() => {
    const client = createInsForgeClient();

    if (!client) {
      return;
    }

    const realtime = client.realtime;
    const listChannel = "crm:conversations";
    const detailChannel = selectedConversationId ? `crm:conversation:${selectedConversationId}` : undefined;
    const events = [
      "message_created",
      "conversation_changed",
      "contact_updated",
      "message_status_updated",
      "ai_run_recorded"
    ];
    let disposed = false;

    const handleRealtimeEvent = (message: unknown) => {
      const payload = normalizeRealtimePayload(message);

      if (payload.conversationId) {
        scheduleConversationRefresh(payload.conversationId);
        return;
      }

      scheduleConversationListRefresh();
    };

    const handleConnect = () => {
      if (!disposed) {
        setRealtimeStatus("connected");
      }
    };

    const handleDisconnect = () => {
      if (!disposed) {
        setRealtimeStatus("reconnecting");
      }
    };

    const handleError = () => {
      if (!disposed) {
        setRealtimeStatus("error");
      }
    };

    const startRealtime = async () => {
      setRealtimeStatus("connecting");

      try {
        await realtime.connect();
        if (disposed) {
          return;
        }

        const listSubscription = await realtime.subscribe(listChannel);
        if (!listSubscription.ok) {
          throw new Error(listSubscription.error?.message || "Could not subscribe to conversation updates.");
        }

        if (detailChannel) {
          const detailSubscription = await realtime.subscribe(detailChannel);
          if (!detailSubscription.ok) {
            throw new Error(detailSubscription.error?.message || "Could not subscribe to selected conversation.");
          }
        }

        if (!disposed) {
          setRealtimeStatus("connected");
        }
      } catch {
        if (!disposed) {
          setRealtimeStatus("error");
        }
      }
    };

    events.forEach((eventName) => realtime.on(eventName, handleRealtimeEvent));
    realtime.on("connect", handleConnect);
    realtime.on("disconnect", handleDisconnect);
    realtime.on("connect_error", handleError);
    realtime.on("error", handleError);

    void startRealtime();

    return () => {
      disposed = true;
      events.forEach((eventName) => realtime.off(eventName, handleRealtimeEvent));
      realtime.off("connect", handleConnect);
      realtime.off("disconnect", handleDisconnect);
      realtime.off("connect_error", handleError);
      realtime.off("error", handleError);
      realtime.unsubscribe(listChannel);
      if (detailChannel) {
        realtime.unsubscribe(detailChannel);
      }
      realtime.disconnect();
    };
    // The realtime handlers use debounce refs and normal fetch refreshes; the channel boundary only changes with the selected conversation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedConversationId]);

  async function sendMessage() {
    if (!selected || !composer.trim()) {
      return;
    }

    setBusy("send");
    setNotice(undefined);
    const response = await fetch("/api/whatsapp/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversationId: selected.conversation.id, body: composer.trim() })
    });
    const payload = await response.json();
    if (!response.ok) {
      setNotice(payload.error || "Message blocked.");
    } else {
      setComposer("");
      setNotice("Message sent and stored.");
      await refreshConversation(selected.conversation.id);
    }
    setBusy(undefined);
  }

  async function sendTemplate() {
    if (!selected || !selectedTemplate) {
      return;
    }

    setBusy("template");
    setNotice(undefined);
    const response = await fetch("/api/whatsapp/send-template", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        conversationId: selected.conversation.id,
        templateId: selectedTemplate.id,
        variables: templateVars
      })
    });
    const payload = await response.json();
    if (!response.ok) {
      setNotice(payload.error || "Template send blocked.");
    } else {
      setTemplateVars({});
      setNotice("Template sent and stored.");
      await refreshConversation(selected.conversation.id);
    }
    setBusy(undefined);
  }

  async function updateConversation(patch: Record<string, unknown>) {
    if (!selected) {
      return;
    }

    setBusy("update");
    await fetch(`/api/conversations/${selected.conversation.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch)
    });
    await refreshConversation(selected.conversation.id);
    setBusy(undefined);
  }

  async function addInternalNote() {
    if (!selected || !note.trim()) {
      return;
    }

    setBusy("note");
    await fetch(`/api/conversations/${selected.conversation.id}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: note.trim() })
    });
    setNote("");
    await refreshConversation(selected.conversation.id);
    setBusy(undefined);
  }

  if (!selected) {
    return (
      <section className="flex h-[calc(100vh-56px)] items-center justify-center bg-[#0b141a] p-8 text-[#e9edef]">
        <div className="text-center">
          <h1 className="text-lg font-semibold">Inbox is empty</h1>
          <p className="mt-2 text-sm text-[#8696a0]">New WhatsApp conversations will appear here.</p>
        </div>
      </section>
    );
  }

  return (
    <section
      className={`grid h-[calc(100dvh-56px)] min-h-0 overflow-hidden bg-[#0b141a] text-[#e9edef] transition-[grid-template-columns] duration-200 ${
        isProfileCollapsed ? "grid-cols-[390px_minmax(540px,1fr)_56px]" : "grid-cols-[390px_minmax(540px,1fr)_360px]"
      }`}
    >
      <aside className="flex min-w-0 flex-col border-r border-[#2a3942] bg-[#111b21]">
        <div className="border-b border-[#2a3942] px-4 py-3">
          <div className="mb-3 flex items-center justify-between">
            <h1 className="text-[22px] font-bold leading-tight text-[#f0f2f5]">WhatsApp</h1>
            <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${realtimeStatusClass(realtimeStatus)}`}>
              {realtimeStatusLabel(realtimeStatus)}
            </span>
          </div>
          <label className="focus-within:ring-2 focus-within:ring-[#00a884] flex h-10 items-center gap-3 rounded-full border border-transparent bg-[#202c33] px-4 text-sm text-[#8696a0]">
            <Search size={18} aria-hidden="true" />
            <input
              className="min-w-0 flex-1 bg-transparent text-[15px] text-[#e9edef] outline-none placeholder:text-[#8696a0]"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search or start a new chat"
            />
          </label>
          <div className="scrollbar-thin mt-3 flex gap-2 overflow-x-auto pb-0.5 text-sm">
            {[
              ["all", "All"],
              ["needs_reply", "Needs reply"],
              ["chatbot", "Chatbot"],
              ["human", "Human"]
            ].map(([value, label]) => (
              <button
                key={value}
                className={`focus-ring shrink-0 rounded-full border px-4 py-1.5 font-semibold ${
                  filter === value
                    ? "border-[#00a884] bg-[#00a884] text-[#061a14]"
                    : "border-[#2a3942] bg-[#111b21] text-[#d1d7db] hover:bg-[#202c33]"
                }`}
                onClick={() => setFilter(value as typeof filter)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
          {filteredBundles.map((bundle) => {
            const isSelected = bundle.conversation.id === selected.conversation.id;
            const hasUnread = bundle.conversation.unreadCount > 0;
            const initials = contactInitials(bundle.contact.displayName, bundle.contact.phoneE164);
            const listStatus = bundle.conversation.humanTakeover
              ? "Human"
              : bundle.conversation.aiEnabled
                ? "Chatbot on"
                : "Chatbot off";

            return (
              <button
                key={bundle.conversation.id}
                className={`group w-full px-3 text-left transition hover:bg-[#1b282f] ${
                  isSelected ? "bg-[#2a3942]" : ""
                }`}
                onClick={() => setSelectedId(bundle.conversation.id)}
              >
                <div className="flex gap-3 border-b border-[#1f2c33] py-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#3b4a52] bg-[#2b3941] text-sm font-bold text-[#ffd279] shadow-inner">
                    {initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-[15px] font-semibold leading-5 text-[#f0f2f5]">
                          {bundle.contact.displayName}
                        </div>
                        <div className="truncate text-[12px] leading-4 text-[#8696a0]">{bundle.contact.phoneE164}</div>
                      </div>
                      <div className={`shrink-0 text-[11px] leading-5 ${hasUnread ? "font-bold text-[#25d366]" : "text-[#8696a0]"}`}>
                        {formatListTime(bundle.conversation.lastMessageAt)}
                      </div>
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <p className="min-w-0 flex-1 truncate text-[13px] leading-5 text-[#aebac1]">
                        {bundle.conversation.lastMessagePreview}
                      </p>
                      {hasUnread && (
                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#25d366] px-1.5 text-[11px] font-bold leading-none text-[#061a14]">
                          {bundle.conversation.unreadCount > 99 ? "99+" : bundle.conversation.unreadCount}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex min-h-4 items-center gap-1.5 text-[11px] font-medium text-[#7fa1ad]">
                      <span className={bundle.conversation.humanTakeover ? "text-[#ffb4ac]" : "text-[#8fd7ff]"}>{listStatus}</span>
                      {bundle.contact.handoffStatus === "ready" && <span className="text-[#ffd279]">Handoff ready</span>}
                      {bundle.contact.optedOut && <span className="text-[#ffb4ac]">Opted out</span>}
                      {bundle.contact.leadStage === "lost" && <span className="text-[#ffb4ac]">Not interested</span>}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
          {filteredBundles.length === 0 && (
            <div className="px-5 py-8 text-center text-sm text-[#8696a0]">
              No conversations match this filter.
            </div>
          )}
        </div>
      </aside>

      <main className="flex min-h-0 min-w-0 flex-col bg-[#0b141a]">
        <div className="flex min-h-[56px] items-center justify-between border-b border-[#2a3942] bg-[#111b21] px-4 text-[#e9edef]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2a3942] text-[#00a884]">
                <UserRoundCheck size={18} aria-hidden="true" />
              </div>
              <h2 className="truncate text-base font-semibold text-[#f0f2f5]">{selected.contact.displayName}</h2>
              <StatusPill tone={selected.conversation.status === "open" ? "green" : selected.conversation.status === "resolved" ? "gray" : "gold"}>
                {selected.conversation.status}
              </StatusPill>
              <StatusPill tone={freeformPolicy?.allowed ? "green" : "clay"}>{freeformPolicy?.label}</StatusPill>
              <StatusPill tone={aiPolicy?.allowed ? "blue" : "red"}>{aiPolicy?.allowed ? "Chatbot ready" : "Chatbot blocked"}</StatusPill>
            </div>
            <div className="mt-0.5 pl-11 text-xs text-[#8696a0]">
              {selected.contact.customerServiceWindowExpiresAt
                ? `Window expires ${formatTime(selected.contact.customerServiceWindowExpiresAt)}`
                : "No active customer service window"}
            </div>
          </div>
        </div>

        <div className="relative min-h-0 flex-1">
          <div
            ref={messageScrollRef}
            className="chat-doodle-bg scrollbar-chat h-full overflow-y-auto overscroll-contain px-5 py-3"
            onScroll={updatePinnedState}
          >
            <div className="mx-auto flex w-full max-w-[980px] flex-col gap-1.5 pb-1">
              {selected.messages.map((message, index) => {
                const previousMessage = selected.messages[index - 1];
                const showDay = !previousMessage || !isSameDay(previousMessage.createdAt, message.createdAt);
                const metaTone = messageMetaTone(message);

                return (
                  <div key={message.id}>
                    {showDay && (
                      <div className="mb-2 flex justify-center">
                        <span className="rounded-md border border-white/8 bg-[#1f272d]/92 px-2.5 py-1 text-[11px] font-medium text-[#c5cfd4] shadow-sm backdrop-blur">
                          {formatDay(message.createdAt)}
                        </span>
                      </div>
                    )}
                    <div className={`flex ${message.direction === "inbound" ? "justify-start" : "justify-end"}`}>
                      <div
                        className={`w-fit max-w-[min(660px,66%)] rounded-[10px] border px-2.5 py-1.5 shadow-[0_2px_8px_rgb(0_0_0_/_0.22)] ${
                          message.direction === "inbound" ? "rounded-bl-md" : "rounded-br-md"
                        } ${messageTone(message)}`}
                        title={messageActorLabel(message)}
                      >
                        <p className="whitespace-pre-wrap break-words text-[14.5px] leading-[1.38]">{message.body}</p>
                        <div className={`mt-0.5 flex items-center justify-end gap-0.5 text-[10.5px] leading-none ${metaTone}`}>
                          {message.messageType === "template" && <FileText size={12} aria-hidden="true" />}
                          <span>{formatClock(message.createdAt)}</span>
                          {message.direction === "outbound" && outboundStatusIcon(message)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {showJumpToLatest && (
            <button
              className="focus-ring absolute bottom-4 right-5 inline-flex h-10 items-center gap-2 rounded-full border border-white/15 bg-[#111714]/95 px-3 text-xs font-semibold text-[#f3f7f2] shadow-[0_10px_28px_rgb(0_0_0_/_0.28)] backdrop-blur hover:bg-[#18201c]"
              onClick={() => scrollToLatest("smooth")}
            >
              <ArrowDown size={15} aria-hidden="true" />
              Latest
            </button>
          )}
        </div>

        <div className="border-t border-[#2a3942] bg-[#111b21] px-3 py-2">
          {notice && (
            <div className="mb-2 flex items-center gap-2 rounded-lg border border-[#f3c04e]/45 bg-[#3d3012] px-3 py-2 text-sm text-[#ffd46b]">
              <ShieldAlert size={15} aria-hidden="true" />
              {notice}
            </div>
          )}
          {threadId && composerMode === "reply" && <DraftAssistant key={threadId} conversationId={threadId}
            disabled={!aiPolicy?.allowed} hasText={Boolean(composer.trim())} onUse={setComposer} />}
          <div className="grid grid-cols-[minmax(0,1fr)_40px] items-end gap-2">
            <textarea
              className="focus-ring min-h-10 resize-none rounded-[20px] border border-transparent bg-[#202c33] px-3.5 py-2 text-sm leading-5 text-[#e9edef] outline-none placeholder:text-[#8696a0]"
              value={composer}
              onChange={(event) => setComposer(event.target.value)}
              placeholder={freeformPolicy?.allowed ? "Type a freeform WhatsApp reply" : "Freeform blocked. Use an approved template."}
            />
            <button
              className="focus-ring flex h-10 w-10 items-center justify-center rounded-full bg-[#008069] text-[#e9edef] hover:bg-[#00a884]"
              onClick={sendMessage}
              disabled={!freeformPolicy?.allowed || !composer.trim() || busy === "send"}
              aria-label="Send WhatsApp reply"
            >
              <Send size={18} aria-hidden="true" />
            </button>
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2">
            <div className="inline-flex rounded-full border border-[#2a3942] bg-[#202c33] p-0.5 text-sm">
              <button
                className={`focus-ring rounded-full px-3 py-0.5 font-medium ${
                  composerMode === "reply" ? "bg-[#00a884] text-[#061a14]" : "text-[#aebac1]"
                }`}
                onClick={() => setComposerMode("reply")}
              >
                Reply
              </button>
              <button
                className={`focus-ring rounded-full px-3 py-0.5 font-medium ${
                  composerMode === "template" ? "bg-[#f2994a] text-[#1b1209]" : "text-[#aebac1]"
                }`}
                onClick={() => setComposerMode("template")}
              >
                Template
              </button>
            </div>
            {composerMode === "reply" && (
              <div className="text-xs text-[#8696a0]">{freeformPolicy?.allowed ? "Freeform window open" : "Template required"}</div>
            )}
          </div>

          {composerMode === "template" && (
            <div className="mt-1.5 grid grid-cols-[200px_1fr_auto] gap-2">
              <select
                className="focus-ring h-9 rounded-full border border-[#2a3942] bg-[#202c33] px-3 text-sm text-[#e9edef] outline-none"
                value={selectedTemplateId}
                onChange={(event) => {
                  setSelectedTemplateId(event.target.value);
                  setTemplateVars({});
                }}
              >
                {templates.map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.name}
                  </option>
                ))}
              </select>
              <div className="flex min-w-0 gap-2 overflow-x-auto">
                {selectedTemplate?.variablesSchema.map((variable) => (
                  <input
                    key={variable}
                    className="focus-ring h-9 min-w-36 rounded-full border border-[#2a3942] bg-[#202c33] px-3 text-sm text-[#e9edef] outline-none placeholder:text-[#8696a0]"
                    value={templateVars[variable] || ""}
                    onChange={(event) => setTemplateVars((current) => ({ ...current, [variable]: event.target.value }))}
                    placeholder={variable}
                  />
                ))}
              </div>
              <button
                className="focus-ring inline-flex h-9 items-center gap-2 rounded-full bg-[#f2994a] px-3.5 text-sm font-semibold text-[#1b1209] hover:bg-[#ffb070]"
                onClick={sendTemplate}
                disabled={!templatePolicy?.allowed || busy === "template" || selectedTemplate?.status !== "approved"}
              >
                <MessageSquarePlus size={16} aria-hidden="true" />
                Send template
              </button>
            </div>
          )}
        </div>
      </main>

      <aside
        className={`min-w-0 border-l border-[#2a3942] bg-[#111b21] ${
          isProfileCollapsed ? "overflow-hidden" : "scrollbar-thin overflow-y-auto"
        }`}
      >
        {isProfileCollapsed ? (
          <div className="flex h-full flex-col items-center gap-3 px-2 py-3">
            <button
              className="focus-ring flex h-9 w-9 items-center justify-center rounded-full border border-[#2a3942] bg-[#202c33] text-[#d1d7db] hover:bg-[#26343c] hover:text-[#00a884]"
              onClick={() => setIsProfileCollapsed(false)}
              aria-label="Expand customer profile"
              title="Expand customer profile"
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#063b30] text-[#58f2c2]">
              <UserRoundCheck size={18} aria-hidden="true" />
            </div>
            <div className="mt-1 [writing-mode:vertical-rl] rotate-180 text-xs font-semibold uppercase tracking-[0.12em] text-[#8696a0]">
              Profile
            </div>
            <span
              className={`mt-auto mb-1 h-2.5 w-2.5 rounded-full ${
                selected.contact.optedOut ? "bg-[#ff7b72]" : "bg-[#00a884]"
              }`}
              title={selected.contact.optedOut ? "Opted out" : "Contactable"}
            />
          </div>
        ) : (
          <>
        <div className="border-b border-[#2a3942] p-3">
          <div className="flex items-center justify-between">
            <div className="flex min-w-0 items-center gap-2">
              <button
                className="focus-ring flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#2a3942] bg-[#202c33] text-[#d1d7db] hover:bg-[#26343c] hover:text-[#00a884]"
                onClick={() => setIsProfileCollapsed(true)}
                aria-label="Collapse customer profile"
                title="Collapse customer profile"
              >
                <ChevronRight size={16} aria-hidden="true" />
              </button>
              <h2 className="truncate text-sm font-semibold text-[#f0f2f5]">Customer Profile</h2>
            </div>
            <StatusPill tone={selected.contact.optedOut ? "red" : "green"}>{selected.contact.optedOut ? "Opted out" : "Contactable"}</StatusPill>
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-full border border-[#2a3942] bg-[#202c33] p-1 text-xs">
            {[
              ["lead", "Lead"],
              ["chatbot", "Chatbot"],
              ["notes", "Notes"]
            ].map(([value, label]) => (
              <button
                key={value}
                className={`focus-ring rounded-full px-2 py-1 font-semibold ${
                  sideTab === value ? "bg-[#00a884] text-[#061a14]" : "text-[#aebac1] hover:text-[#e9edef]"
                }`}
                onClick={() => setSideTab(value as typeof sideTab)}
              >
                {label}
              </button>
            ))}
          </div>
          {sideTab === "lead" && (
            <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-xs">
            <div className="rounded-lg border border-[#2a3942] bg-[#202c33] p-2">
              <div className="text-[#8696a0]">Stage</div>
              <select
                className="mt-1 w-full bg-transparent font-semibold text-[#e9edef] outline-none"
                value={selected.contact.leadStage}
                onChange={(event) => updateConversation({ contact: { leadStage: event.target.value } })}
              >
                {["new", "qualified", "interested", "booked", "won", "lost"].map((stage) => (
                  <option key={stage} value={stage}>
                    {stage}
                  </option>
                ))}
              </select>
            </div>
            <div className="rounded-lg border border-[#2a3942] bg-[#202c33] p-2">
              <div className="text-[#8696a0]">Score</div>
              <div className="mt-1 font-semibold">{selected.contact.leadScore}/100</div>
            </div>
            <div className="rounded-lg border border-[#2a3942] bg-[#202c33] p-2">
              <div className="text-[#8696a0]">City</div>
              <div className="mt-1 font-semibold">{selected.contact.city || "Unknown"}</div>
            </div>
            <div className="rounded-lg border border-[#2a3942] bg-[#202c33] p-2">
              <div className="text-[#8696a0]">Source</div>
              <div className="mt-1 font-semibold">{selected.contact.leadOrigin || selected.contact.source}</div>
            </div>
            </div>
          )}
        </div>

        {sideTab === "lead" && (
          <div className="border-b border-[#2a3942] p-3">
          <h3 className="mb-2.5 text-sm font-semibold text-[#f0f2f5]">Lead Memory</h3>
          <div className="space-y-1.5 text-sm">
            <div className="rounded-lg border border-[#2a3942] bg-[#202c33] p-2.5">
              <div className="text-xs text-[#8696a0]">Business</div>
              <div className="mt-1 font-semibold">
                {selected.contact.businessName || selected.contact.businessType || "Unknown"}
              </div>
            </div>
            <div className="rounded-lg border border-[#2a3942] bg-[#202c33] p-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs text-[#8696a0]">AI usage</div>
                <div className="text-[11px] text-[#8696a0]">{selected.aiUsage.runCount} runs</div>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <div className="font-semibold text-[#f0f2f5]">{formatCostUsd(selected.aiUsage.costUsd)}</div>
                <div className="text-[11px] text-[#8696a0]">{formatUsageBasis(selected.aiUsage)}</div>
              </div>
              <div className="mt-1 grid grid-cols-3 gap-1 text-[11px] text-[#aebac1]">
                <div>
                  <span className="block text-[#8696a0]">Tokens</span>
                  {formatTokenCount(selected.aiUsage.totalTokens)}
                </div>
                <div>
                  <span className="block text-[#8696a0]">Input</span>
                  {formatTokenCount(selected.aiUsage.promptTokens)}
                </div>
                <div>
                  <span className="block text-[#8696a0]">Output</span>
                  {formatTokenCount(selected.aiUsage.completionTokens)}
                </div>
              </div>
              {selected.aiUsage.cachedTokens > 0 && (
                <div className="mt-1 text-[11px] text-[#58f2c2]">
                  {formatTokenCount(selected.aiUsage.cachedTokens)} cached tokens used
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              <div className="rounded-lg border border-[#2a3942] bg-[#202c33] p-2">
                <div className="text-[#8696a0]">Interest</div>
                <div className="mt-1 font-semibold">{selected.contact.serviceInterest || "Unknown"}</div>
              </div>
              <div className="rounded-lg border border-[#2a3942] bg-[#202c33] p-2">
                <div className="text-[#8696a0]">Call slot</div>
                <div className="mt-1 font-semibold">{selected.contact.preferredCallSlot || "Missing"}</div>
              </div>
              <div className="rounded-lg border border-[#2a3942] bg-[#202c33] p-2">
                <div className="text-[#8696a0]">Handoff</div>
                <div className="mt-1 font-semibold">{selected.contact.handoffStatus.replace("_", " ")}</div>
              </div>
              <div className="rounded-lg border border-[#2a3942] bg-[#202c33] p-2">
                <div className="text-[#8696a0]">Urgency</div>
                <div className="mt-1 font-semibold">{selected.contact.urgency || "Unknown"}</div>
              </div>
            </div>
            {selected.contact.painPoint && (
              <div className="rounded-lg border border-[#2a3942] bg-[#202c33] p-2.5">
                <div className="text-xs text-[#8696a0]">Need</div>
                <div className="mt-1 text-sm leading-5">{selected.contact.painPoint}</div>
              </div>
            )}
            {selected.contact.conversationSummary && (
              <div className="rounded-lg border border-[#2a3942] bg-[#202c33] p-2.5">
                <div className="text-xs text-[#8696a0]">Summary</div>
                <div className="mt-1 text-sm leading-5">{selected.contact.conversationSummary}</div>
              </div>
            )}
            {selected.contact.handoffReason && (
              <div className="rounded-lg border border-[#f3c04e]/45 bg-[#3d3012] p-2.5 text-[#ffd46b]">
                <div className="text-xs font-semibold">Handoff reason</div>
                <div className="mt-1 text-xs">{selected.contact.handoffReason}</div>
              </div>
            )}
          </div>
          </div>
        )}

        {sideTab === "chatbot" && (
          <div className="border-b border-[#2a3942] p-3">
          <h3 className="mb-2.5 text-sm font-semibold text-[#f0f2f5]">Chatbot Controls</h3>
          <div className="space-y-2.5">
            <label className="block text-xs font-medium text-[#8696a0]">
              Assigned to
              <select
                className="focus-ring mt-1 h-9 w-full rounded-lg border border-[#2a3942] bg-[#202c33] px-3 text-sm text-[#e9edef] outline-none"
                value={selected.conversation.assignedUserId || ""}
                onChange={(event) => updateConversation({ assignedUserId: event.target.value })}
              >
                <option value="">Unassigned</option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-[#8696a0]">
              Chatbot status
              <select
                className="focus-ring mt-1 h-9 w-full rounded-lg border border-[#2a3942] bg-[#202c33] px-3 text-sm text-[#e9edef] outline-none"
                value={selected.conversation.aiEnabled && !selected.conversation.humanTakeover ? "active" : "off"}
                onChange={(event) =>
                  updateConversation(
                    event.target.value === "active"
                      ? { aiEnabled: true, aiMode: "auto", humanTakeover: false }
                      : { aiEnabled: false, aiMode: "off" }
                  )
                }
              >
                <option value="active">active</option>
                <option value="off">paused</option>
              </select>
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                className="focus-ring inline-flex h-9 items-center justify-center gap-2 rounded-full border border-[#2a3942] bg-[#202c33] px-3 text-sm font-medium text-[#d1d7db] hover:bg-[#26343c]"
                onClick={() =>
                  updateConversation(
                    selected.conversation.humanTakeover
                      ? { humanTakeover: false, aiEnabled: true, aiMode: "auto" }
                      : { humanTakeover: true, aiEnabled: false, aiMode: "off" }
                  )
                }
                disabled={busy === "update"}
              >
                <UserCheck size={16} aria-hidden="true" />
                {selected.conversation.humanTakeover ? "Release" : "Take over"}
              </button>
              <button
                className="focus-ring inline-flex h-9 items-center justify-center gap-2 rounded-full border border-[#2a3942] bg-[#202c33] px-3 text-sm font-medium text-[#d1d7db] hover:bg-[#26343c]"
                onClick={() => updateConversation({ status: "resolved" })}
                disabled={busy === "update"}
              >
                <CheckCheck size={16} aria-hidden="true" />
                Close
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              <div className="rounded-lg border border-[#2a3942] bg-[#202c33] p-2">
                <div className="flex items-center gap-1 text-[#8696a0]">
                  <UserRoundCheck size={13} aria-hidden="true" />
                  Human
                </div>
                <div className="mt-1 font-semibold">{selected.conversation.humanTakeover ? "Takeover active" : "Chatbot allowed"}</div>
              </div>
              <div className="rounded-lg border border-[#2a3942] bg-[#202c33] p-2">
                <div className="flex items-center gap-1 text-[#8696a0]">
                  <Clock size={13} aria-hidden="true" />
                  Window
                </div>
                <div className="mt-1 font-semibold">{freeformPolicy?.allowed ? "Open" : "Closed"}</div>
              </div>
            </div>
          </div>
          </div>
        )}

        {sideTab === "chatbot" && (
          <div className="border-b border-[#2a3942] p-3">
          <h3 className="mb-2.5 text-sm font-semibold text-[#f0f2f5]">Compliance</h3>
          <div className="space-y-1.5 text-sm">
            <div className="rounded-lg border border-[#2a3942] bg-[#202c33] p-2.5">
              <div className="font-semibold">{freeformPolicy?.label}</div>
              <div className="mt-1 text-xs leading-5 text-[#8696a0]">{freeformPolicy?.message}</div>
            </div>
            <div className="rounded-lg border border-[#2a3942] bg-[#202c33] p-2.5">
              <div className="font-semibold">{aiPolicy?.allowed ? "Chatbot can reply" : "Chatbot blocked"}</div>
              <div className="mt-1 text-xs leading-5 text-[#8696a0]">{aiPolicy?.reason}</div>
            </div>
            <div className="rounded-lg border border-[#2a3942] bg-[#202c33] p-2.5">
              <div className="font-semibold">{templatePolicy?.label || "Select template"}</div>
              <div className="mt-1 text-xs leading-5 text-[#8696a0]">{templatePolicy?.message || "Template state depends on category and opt-in."}</div>
            </div>
            {selected.contact.optedOut && (
              <div className="rounded-lg border border-[#ff7b72]/45 bg-[#3a1d1d] p-2.5 text-[#ff9c96]">
                <div className="font-semibold">Opt-out reason</div>
                <div className="mt-1 text-xs">{selected.contact.optOutReason}</div>
              </div>
            )}
          </div>
          </div>
        )}

        {sideTab === "notes" && (
          <div className="p-3">
          <h3 className="mb-2.5 text-sm font-semibold text-[#f0f2f5]">Internal Notes</h3>
          <div className="space-y-1.5">
            {selected.notes.map((item) => (
              <div key={item.id} className="rounded-lg border border-[#2a3942] bg-[#202c33] p-2.5 text-sm">
                <p>{item.body}</p>
                <div className="mt-2 text-xs text-[#8696a0]">{formatTime(item.createdAt)}</div>
              </div>
            ))}
            <textarea
              className="focus-ring min-h-20 w-full resize-none rounded-lg border border-[#2a3942] bg-[#202c33] p-2.5 text-sm text-[#e9edef] outline-none placeholder:text-[#8696a0]"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Add internal note"
            />
            <button
              className="wa-button-primary h-9"
              onClick={addInternalNote}
              disabled={!note.trim() || busy === "note"}
            >
              <PauseCircle size={15} aria-hidden="true" />
              Add note
            </button>
          </div>
          </div>
        )}
          </>
        )}
      </aside>
    </section>
  );
}
