import { PageHeader } from "@/components/layout/page-header";
import { PortalProfile } from "@/components/portal/portal-profile";
import { loadMyPortal } from "../load";

export const metadata = { title: "Profile" };

/** FR-15.10 */
export default async function MyProfilePage() {
  const { data } = await loadMyPortal();
  return (
    <>
      <PageHeader title="Profile" />
      <PortalProfile data={data} readOnly={false} />
    </>
  );
}
