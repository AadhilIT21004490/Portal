import { PageHeader } from "@/components/layout/page-header";
import { PortalMocks } from "@/components/portal/portal-mocks";
import { loadMyPortal } from "../load";

export const metadata = { title: "My mocks" };

/** FR-15.8 */
export default async function MyMocksPage() {
  const { data } = await loadMyPortal();
  return (
    <>
      <PageHeader
        title="My mock interviews"
        description="Times are Sri Lanka time, with your own time zone below."
      />
      <PortalMocks data={data} />
    </>
  );
}
