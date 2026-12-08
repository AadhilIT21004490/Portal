import { PageHeader } from "@/components/layout/page-header";
import { PortalClasses } from "@/components/portal/portal-classes";
import { loadMyPortal } from "../load";

export const metadata = { title: "My classes" };

/** FR-15.2 */
export default async function MyClassesPage() {
  const { data } = await loadMyPortal();
  return (
    <>
      <PageHeader title="My classes" description="Times are Sri Lanka time." />
      <PortalClasses data={data} />
    </>
  );
}
