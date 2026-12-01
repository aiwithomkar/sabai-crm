import { FileCheck2, RefreshCw, Variable } from "lucide-react";
import { StatusPill } from "@/components/status-pill";
import { getTemplates } from "@/lib/data/repository";
import { getTemplateOperationalChecks, type WhatsAppPolicySeverity } from "@/lib/policy/whatsapp";

export const dynamic = "force-dynamic";

const statusTone = {
  approved: "green",
  pending: "gold",
  rejected: "red",
  paused: "clay"
} as const;

const policyTone: Record<WhatsAppPolicySeverity, "green" | "gold" | "red"> = {
  pass: "green",
  warning: "gold",
  block: "red"
};

export default async function TemplatesPage() {
  const templates = await getTemplates();

  return (
    <section className="wa-page scrollbar-thin">
      <div className="wa-page-header">
        <div>
          <h1 className="wa-title">Templates</h1>
          <p className="wa-subtle text-sm">Read-only WhatsApp template records. This CRM does not create or submit Meta templates automatically.</p>
        </div>
        <button className="wa-button-ghost focus-ring">
          <RefreshCw size={16} aria-hidden="true" />
          Sync from Meta
        </button>
      </div>

      <div className="grid gap-3">
        {templates.map((template) => {
          const checks = getTemplateOperationalChecks(template);
          return (
            <article key={template.id} className="wa-card p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <FileCheck2 size={17} className="text-[#00a884]" aria-hidden="true" />
                    <h2 className="font-semibold text-[#f0f2f5]">{template.name}</h2>
                    <StatusPill tone={statusTone[template.status]}>{template.status}</StatusPill>
                    <StatusPill tone="blue">{template.category}</StatusPill>
                  </div>
                  <p className="mt-3 max-w-3xl rounded-lg border border-[#2a3942] bg-[#202c33] p-3 text-sm leading-6 text-[#e9edef]">{template.body}</p>
                </div>
                <div className="text-right text-xs text-[#8696a0]">
                  <div>{template.language}</div>
                  <div className="mt-1">{template.metaTemplateId || "No Meta ID yet"}</div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {template.variablesSchema.map((variable) => (
                  <span
                    key={variable}
                    className="inline-flex items-center gap-1 rounded-full border border-[#2a3942] bg-[#202c33] px-2.5 py-1 text-xs text-[#aebac1]"
                  >
                    <Variable size={13} aria-hidden="true" />
                    {variable}
                  </span>
                ))}
              </div>
              <div className="mt-4 grid gap-2 text-sm lg:grid-cols-2">
                {checks.map((check) => (
                  <div key={check.code} className="wa-muted-card flex items-start justify-between gap-3 p-3">
                    <div>
                      <div className="font-medium">{check.label}</div>
                      <div className="mt-1 text-xs leading-5 text-[#8696a0]">{check.message}</div>
                    </div>
                    <StatusPill tone={policyTone[check.severity]}>{check.severity}</StatusPill>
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
