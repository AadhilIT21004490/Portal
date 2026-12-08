import { PageHeader } from "@/components/layout/page-header";
import { PortalNotices } from "@/components/portal/portal-notices";
import { loadMyPortal } from "../load";

export const metadata = { title: "Notices" };

/** FR-15.6 */
export default async function MyNoticesPage() {
  const { data } = await loadMyPortal();
  return (
    <>
      <PageHeader title="Notices" />
      <PortalNotices data={data} />
    </>
  );
}
