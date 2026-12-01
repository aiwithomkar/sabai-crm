import { Activity, Bot, CheckCircle2, Clock, Megaphone, OctagonAlert, UserRoundCheck } from "lucide-react";
import { getAnalytics } from "@/lib/data/repository";

export const dynamic = "force-dynamic";

const metricIcons = {
  "Open conversations": Activity,
  "Pending conversations": Clock,
  "AI handled": Bot,
  "Human takeovers": UserRoundCheck,
  "Opt-outs": OctagonAlert,
  "Campaign sent": Megaphone,
  "Campaign failed": CheckCircle2
};

export default async function AnalyticsPage() {
  const analytics = await getAnalytics();
  const metrics = [
    ["Open conversations", analytics.openConversations],
    ["Pending conversations", analytics.pendingConversations],
    ["AI handled", analytics.aiHandled],
    ["Human takeovers", analytics.humanTakeovers],
    ["Opt-outs", analytics.optedOut],
    ["Campaign sent", analytics.campaignSent],
    ["Campaign failed", analytics.campaignFailed]
  ] as const;

  return (
    <section className="wa-page scrollbar-thin">
      <div className="wa-page-header">
        <div>
          <h1 className="wa-title">Analytics</h1>
          <p className="wa-subtle text-sm">Operational WhatsApp metrics for inbox load, chatbot handling, handoffs, and campaign health.</p>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {metrics.map(([label, value]) => {
          const Icon = metricIcons[label];
          return (
            <div key={label} className="wa-card p-4">
              <div className="flex items-center justify-between">
                <div className="wa-subtle text-sm">{label}</div>
                <Icon size={18} className="text-[#00a884]" aria-hidden="true" />
              </div>
              <div className="mt-3 text-3xl font-semibold text-[#f0f2f5]">{value}</div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
