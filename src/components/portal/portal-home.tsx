import Link from "next/link";
import { CalendarClock, ChevronRight, Megaphone, MessageCircle } from "lucide-react";
import { StatusTag, TeamsLinkBox } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { formatDate, formatDateTime, formatDay, formatTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { PortalData } from "@/server/services/portal";
import { pad2, type PortalLinks } from "./links";

/** FR-15.1: home with next class and Join, one card per enrolment (FR-4.7), latest notices. */
export function PortalHome({ data, links }: { data: PortalData; links: PortalLinks }) {
  const first = data.student.fullName.split(/\s+/)[0];
  const next = data.nextUp;
  return (
    <>
      <section className="rounded-2xl bg-primary p-5 text-white tab:p-6">
        <p className="text-sm text-primary-100">Welcome back</p>
        <h1 className="mt-1 text-2xl font-semibold">{first}</h1>
        <div className="mt-5 rounded-xl bg-white/10 p-4">
          <p className="flex items-center gap-2 text-xs font-medium tracking-wide text-accent uppercase">
            <CalendarClock className="size-4" aria-hidden /> Next up
          </p>
          {next ? (
            <>
              <p className="mt-2 font-semibold">
                Class {pad2(next.cls.number)}
                {next.cls.topic ? `: ${next.cls.topic}` : ""}
              </p>
              <p className="text-sm text-primary-100">
                {next.course} · {next.batch} · {formatDate(next.cls.startsAt!)},{" "}
                {formatTime(next.cls.startsAt!)}
                {next.cls.state === "today" && " (today)"}
              </p>
              <div className="mt-3 text-ink">
                <TeamsLinkBox url={next.cls.meetingLink} />
              </div>
            </>
          ) : (
            <p className="mt-2 text-sm">No upcoming class is scheduled yet.</p>
          )}
        </div>
      </section>

      <div className="mt-5 grid gap-4">
        {data.enrolments.map((e) => (
          <Card key={e.id} className="grid gap-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-medium tracking-wide text-muted uppercase">
                  {e.course.code}
                </p>
                <h2 className="text-lg font-semibold text-primary">{e.course.name}</h2>
                <p className="text-sm text-muted">
                  {e.course.grouping === "batch" ? "Batch" : "Session"} {e.batch.code}
                  {e.batch.startDate &&
                    ` · ${formatDay(e.batch.startDate)}${e.batch.endDate ? ` to ${formatDay(e.batch.endDate)}` : ""}`}
                </p>
              </div>
              {e.status !== "active" && <StatusTag tone="neutral">Withdrawn</StatusTag>}
            </div>

            {e.classes && (
              <div>
                <div className="flex justify-between text-sm">
                  <span className="font-medium">Classes completed</span>
                  <span className="tabular-nums">
                    {e.classes.completed} of {e.classes.total}
                  </span>
                </div>
                <div
                  className="mt-1.5 h-2 overflow-hidden rounded-full bg-primary-50"
                  role="progressbar"
                  aria-label={`${e.course.name}: classes completed`}
                  aria-valuemin={0}
                  aria-valuemax={e.classes.total}
                  aria-valuenow={e.classes.completed}
                >
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{
                      width: `${e.classes.total ? Math.round((e.classes.completed / e.classes.total) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-page px-3 py-2">
                <dt className="text-xs text-muted">Paid</dt>
                <dd className="font-semibold text-success">
                  {formatMoney(e.money.paid, e.currency)}
                </dd>
              </div>
              <div className="rounded-xl bg-page px-3 py-2">
                <dt className="text-xs text-muted">Outstanding</dt>
                <dd className="font-semibold">{formatMoney(e.money.balance, e.currency)}</dd>
              </div>
            </dl>

            <div className="flex flex-wrap gap-2">
              {e.classes && (
                <Button asChild variant="outline" size="sm">
                  <Link href={links.tab("classes")}>My classes</Link>
                </Button>
              )}
              <Button asChild variant="outline" size="sm">
                <Link href={links.tab("payments")}>My payments</Link>
              </Button>
              {e.batch.whatsappGroupUrl && e.status === "active" && (
                <a
                  href={e.batch.whatsappGroupUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-success/30 bg-success-50 px-3 text-sm font-medium text-success hover:bg-success/10"
                >
                  <MessageCircle className="size-4" aria-hidden /> WhatsApp group
                </a>
              )}
            </div>
          </Card>
        ))}
        {data.enrolments.length === 0 && (
          <Card>
            <p className="text-sm text-muted">You are not enrolled in a course yet.</p>
          </Card>
        )}

        <Card>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <Megaphone className="size-4 text-accent" aria-hidden /> Latest notices
            </CardTitle>
            {data.notices.length > 0 && (
              <Link
                href={links.tab("notices")}
                className="flex items-center text-sm font-medium text-primary hover:underline"
              >
                All <ChevronRight className="size-4" aria-hidden />
              </Link>
            )}
          </div>
          {data.notices.length ? (
            <ul className="mt-3 grid gap-3">
              {data.notices.slice(0, 3).map((n) => (
                <li key={n.id} className="border-t border-line pt-3 first:border-0 first:pt-0">
                  <p className="font-medium">{n.title}</p>
                  <p className="text-xs text-muted">{formatDateTime(n.createdAt)}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted">No notices yet.</p>
          )}
        </Card>
      </div>
    </>
  );
}
