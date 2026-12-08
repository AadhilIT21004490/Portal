import { PageHeader } from "@/components/layout/page-header";
import { STUDENT_LINKS } from "@/components/portal/links";
import { PortalPayments } from "@/components/portal/portal-payments";
import { loadMyPortal } from "../load";

export const metadata = { title: "My payments" };

/** FR-15.3 */
export default async function MyPaymentsPage() {
  const { data } = await loadMyPortal();
  return (
    <>
      <PageHeader title="My payments" />
      <PortalPayments data={data} links={STUDENT_LINKS} />
    </>
  );
}
