import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatDay } from "@/lib/dates";
import { openRegistrationLinks } from "@/server/services/registrations";

export const metadata = { title: "Register" };

/** Open batches and sessions. ACL usually shares the direct link for one batch. */
export default async function RegisterIndex() {
  const links = await openRegistrationLinks();
  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold text-primary">Register for an ACL course</h1>
      <p className="mb-6 text-sm text-muted">Choose your course and batch.</p>
      {links.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line bg-white px-4 py-10 text-center text-sm text-muted">
          No batches are open for registration right now. Contact ACL on WhatsApp for the next
          intake.
        </p>
      ) : (
        <ul className="grid gap-3">
          {links.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4 hover:shadow-sm"
              >
                <span>
                  <span className="block font-medium">{l.course}</span>
                  <span className="text-sm text-muted">
                    {l.code}
                    {l.startDate ? ` · starts ${formatDay(l.startDate)}` : ""}
                  </span>
                </span>
                <ArrowRight className="size-5 text-primary-400" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
