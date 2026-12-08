import { PortalHome } from "@/components/portal/portal-home";
import { STUDENT_LINKS } from "@/components/portal/links";
import { loadMyPortal } from "./load";

export const metadata = { title: "Home" };

/** FR-15.1 */
export default async function StudentHome() {
  const { data } = await loadMyPortal();
  return <PortalHome data={data} links={STUDENT_LINKS} />;
}
