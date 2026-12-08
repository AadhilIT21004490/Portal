import { PageHeader } from "@/components/layout/page-header";
import { STUDENT_LINKS } from "@/components/portal/links";
import { PortalAssessments } from "@/components/portal/portal-assessments";
import { loadMyPortal } from "../load";

export const metadata = { title: "Assessments" };

/** FR-15.9 */
export default async function MyAssessmentsPage() {
  const { data } = await loadMyPortal();
  return (
    <>
      <PageHeader
        title="Module assessments"
        description="Submit before the due date. You can send a new version until your work is marked."
      />
      <PortalAssessments data={data} links={STUDENT_LINKS} />
    </>
  );
}
