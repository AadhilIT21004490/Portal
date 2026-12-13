import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { PayUploadForm } from "@/components/portal/pay-upload-form";
import { toDateInputValue } from "@/lib/dates";
import { formatMoney, toCents } from "@/lib/money";
import { colomboToday } from "@/server/status";
import { loadMyPortal } from "../../load";

export const metadata = { title: "Pay & upload" };

/** FR-15.4: only for one of the student's own active enrolments; any other id is a 404. */
export default async function PayUploadPage({
  searchParams,
}: {
  searchParams: Promise<{ enrolment?: string }>;
}) {
  const { data } = await loadMyPortal();
  const { enrolment } = await searchParams;
  const e = data.enrolments.find((x) => x.id === enrolment && x.status === "active");
  if (!e) notFound();
  const balance = toCents(e.money.balance) > 0n ? formatMoney(e.money.balance, e.currency) : null;
  return (
    <>
      <Link
        href="/portal/payments"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-primary"
      >
        <ArrowLeft className="size-4" aria-hidden /> My payments
      </Link>
      <PageHeader
        title="Pay & upload"
        description={`${e.course.name} · ${e.batch.code}. Balance due: ${balance ?? formatMoney("0", e.currency)}`}
      />
      <Card className="max-w-xl">
        <PayUploadForm
          enrolmentId={e.id}
          currency={e.currency}
          today={toDateInputValue(colomboToday())}
          balanceText={balance}
        />
      </Card>
    </>
  );
}
