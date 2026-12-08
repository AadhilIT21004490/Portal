import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Eye } from "lucide-react";
import { UnderlineTabs } from "@/components/kit";
import { portalTabs, previewLinks } from "@/components/portal/links";
import { PortalAssessments } from "@/components/portal/portal-assessments";
import { PortalMocks } from "@/components/portal/portal-mocks";
import { PortalClasses } from "@/components/portal/portal-classes";
import { PortalHome } from "@/components/portal/portal-home";
import { PortalNotices } from "@/components/portal/portal-notices";
import { PortalPayments } from "@/components/portal/portal-payments";
import { PortalProfile } from "@/components/portal/portal-profile";
import { requireAdmin } from "@/server/auth/guards";
import { portalData } from "@/server/services/portal";

export const metadata = { title: "View as student" };

/**
 * FR-18.1: a read-only copy of a student's portal. The same views and data as
 * the student sees, without the upload and edit forms.
 */
export default async function ViewAsStudentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await portalData(id);
  if (!data) notFound();
  const sp = await searchParams;
  const active = data.enrolments.filter((e) => e.status === "active");
  const TABS = portalTabs({
    classes: active.some((e) => e.classes),
    mocks: active.some((e) => e.mocks),
    assessments: active.some((e) => e.assessments),
  });
  const tab = TABS.find((t) => t.value === sp.tab)?.value ?? "home";
  const links = previewLinks(id);
  return (
    <>
      <Link
        href={`/admin/students/${id}`}
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-primary"
      >
        <ArrowLeft className="size-4" aria-hidden /> {data.student.fullName}
      </Link>
      <p className="mb-4 flex items-center gap-2 rounded-xl bg-accent-50 px-4 py-2 text-sm text-accent-800">
        <Eye className="size-4 shrink-0" aria-hidden /> Read-only preview of {data.student.fullName}
        &rsquo;s portal. Nothing here changes their account.
      </p>
      <div className="mb-5 border-b border-line">
        <UnderlineTabs
          items={TABS.map((t) => ({ value: t.value, label: t.label, href: links.tab(t.value) }))}
          value={tab}
          aria-label="Student portal preview"
        />
      </div>
      <div className="mx-auto max-w-5xl">
        {tab === "home" && <PortalHome data={data} links={links} />}
        {tab === "classes" && <PortalClasses data={data} />}
        {tab === "mocks" && <PortalMocks data={data} />}
        {tab === "assessments" && <PortalAssessments data={data} links={links} />}
        {tab === "payments" && <PortalPayments data={data} links={links} />}
        {tab === "notices" && <PortalNotices data={data} />}
        {tab === "profile" && <PortalProfile data={data} readOnly />}
      </div>
    </>
  );
}
