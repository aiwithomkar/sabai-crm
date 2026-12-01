import { InboxClient } from "@/components/inbox-client";
import { getConversationBundles, getTemplates, getUsers } from "@/lib/data/repository";

export const dynamic = "force-dynamic";

export default async function InboxPage() {
  const [bundles, templates, users] = await Promise.all([getConversationBundles(), getTemplates(), getUsers()]);
  return <InboxClient initialBundles={bundles} templates={templates} users={users} />;
}
