import { Megaphone, Pause, Play, Send } from "lucide-react";
import { StatusPill } from "@/components/status-pill";
import { getCampaigns, getTemplates } from "@/lib/data/repository";
import { evaluateCampaignLaunch, type WhatsAppPolicySeverity } from "@/lib/policy/whatsapp";

export const dynamic = "force-dynamic";

const statusTone = {
  draft: "gray",
  scheduled: "gold",
  running: "green",
  paused: "clay",
  completed: "blue",
  failed: "red"
} as const;

const policyTone: Record<WhatsAppPolicySeverity, "green" | "gold" | "red"> = {
  pass: "green",
  warning: "gold",
  block: "red"
};

export default async function CampaignsPage() {
  const [campaigns, templates] = await Promise.all([getCampaigns(), getTemplates()]);

  return (
    <section className="wa-page scrollbar-thin">
      <div className="wa-page-header">
        <div>
          <h1 className="wa-title">Campaigns</h1>
          <p className="wa-subtle text-sm">Template campaigns stay controlled until opt-in, Meta status, and safety checks pass.</p>
        </div>
        <button className="wa-button-primary focus-ring">
          <Megaphone size={16} aria-hidden="true" />
          New campaign
        </button>
      </div>

      <div className="grid gap-3">
        {campaigns.map((campaign) => {
          const template = templates.find((item) => item.id === campaign.templateId);
          const launchPolicy = evaluateCampaignLaunch(campaign, template);
          return (
            <article key={campaign.id} className="wa-card p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-semibold text-[#f0f2f5]">{campaign.name}</h2>
                    <StatusPill tone={statusTone[campaign.status]}>{campaign.status}</StatusPill>
                    <StatusPill tone={launchPolicy.allowed ? "green" : "red"}>{launchPolicy.label}</StatusPill>
                  </div>
                  <p className="wa-subtle mt-1 text-sm">{campaign.segmentDefinition}</p>
                  <div className="mt-2 text-xs text-[#8696a0]">
                    Template: <span className="font-semibold text-[#e9edef]">{template?.name || campaign.templateId}</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button className="wa-button-ghost focus-ring h-9">
                    <Send size={15} aria-hidden="true" />
                    Schedule
                  </button>
                  <button className="wa-button-ghost focus-ring h-9">
                    <Pause size={15} aria-hidden="true" />
                    Pause
                  </button>
                  <button className="wa-button-ghost focus-ring h-9">
                    <Play size={15} aria-hidden="true" />
                    Resume
                  </button>
                </div>
              </div>

              <div className="mt-4 grid gap-2 text-sm lg:grid-cols-2">
                {launchPolicy.checks.map((check) => (
                  <div key={check.code} className="wa-muted-card flex items-start justify-between gap-3 p-3">
                    <div>
                      <div className="font-medium">{check.label}</div>
                      <div className="mt-1 text-xs leading-5 text-[#8696a0]">{check.message}</div>
                    </div>
                    <StatusPill tone={policyTone[check.severity]}>{check.severity}</StatusPill>
                  </div>
                ))}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 text-sm lg:grid-cols-5">
                {[
                  ["Recipients", campaign.recipients],
                  ["Sent", campaign.sent],
                  ["Delivered", campaign.delivered],
                  ["Read", campaign.read],
                  ["Failed", campaign.failed]
                ].map(([label, value]) => (
                  <div key={label} className="wa-muted-card p-3">
                    <div className="text-xs text-[#8696a0]">{label}</div>
                    <div className="mt-1 text-lg font-semibold">{value}</div>
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
