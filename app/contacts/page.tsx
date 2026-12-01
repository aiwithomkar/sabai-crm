import { BriefcaseBusiness, Mail, Phone, Search } from "lucide-react";
import { StatusPill } from "@/components/status-pill";
import { getContacts } from "@/lib/data/repository";

export const dynamic = "force-dynamic";

export default async function ContactsPage() {
  const contacts = await getContacts();

  return (
    <section className="wa-page scrollbar-thin">
      <div className="wa-page-header">
        <div>
          <h1 className="wa-title">Contacts</h1>
          <p className="wa-subtle text-sm">WhatsApp customer records, lead stage, opt-in state, and contactability.</p>
        </div>
        <div className="wa-control flex h-10 items-center gap-2 px-4 text-sm text-[#8696a0]">
          <Search size={16} aria-hidden="true" />
          Search and filters are wired in the next database phase
        </div>
      </div>

      <div className="wa-card overflow-hidden">
        <table className="wa-table">
          <thead>
            <tr>
              <th>Customer</th>
              <th>Business</th>
              <th>Stage</th>
              <th>Handoff</th>
              <th>Opt-in</th>
              <th>Last User Message</th>
            </tr>
          </thead>
          <tbody>
            {contacts.map((contact) => (
              <tr key={contact.id}>
                <td>
                  <div className="font-semibold text-[#f0f2f5]">{contact.displayName}</div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-[#8696a0]">
                    <Phone size={13} aria-hidden="true" />
                    {contact.phoneE164}
                    {contact.email && (
                      <>
                        <Mail size={13} aria-hidden="true" />
                        {contact.email}
                      </>
                    )}
                  </div>
                </td>
                <td className="text-[#d1d7db]">
                  <div className="flex items-center gap-2">
                    <BriefcaseBusiness size={14} aria-hidden="true" />
                    {contact.businessName || contact.businessType || contact.city || "Unknown"}
                  </div>
                  <div className="mt-1 text-xs text-[#8696a0]">{contact.serviceInterest || contact.source}</div>
                </td>
                <td>
                  <StatusPill tone="blue">{contact.leadStage}</StatusPill>
                  <div className="mt-1 text-xs text-[#8696a0]">Score {contact.leadScore}/100</div>
                </td>
                <td>
                  <StatusPill tone={contact.handoffStatus === "ready" || contact.handoffStatus === "notified" ? "gold" : "gray"}>
                    {contact.handoffStatus.replace("_", " ")}
                  </StatusPill>
                  <div className="mt-1 text-xs text-[#8696a0]">{contact.preferredCallSlot || "No call slot"}</div>
                </td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    {contact.optedOut ? (
                      <StatusPill tone="red">opted out</StatusPill>
                    ) : (
                      <StatusPill tone="green">contactable</StatusPill>
                    )}
                    {contact.optedInMarketing && <StatusPill tone="gold">marketing</StatusPill>}
                    {contact.optedInUtility && <StatusPill tone="gray">utility</StatusPill>}
                  </div>
                </td>
                <td className="text-[#d1d7db]">
                  {contact.lastUserMessageAt ? new Date(contact.lastUserMessageAt).toLocaleString("en-IN") : "No message"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
