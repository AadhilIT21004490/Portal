import { CalendarClock, Megaphone, MessageCircle } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Home" };

/** Student home shell (FR-15.1). Filled in by Phase 6. */
export default function StudentHome() {
  return (
    <>
      <section className="rounded-2xl bg-primary p-6 text-white">
        <p className="text-sm text-primary-100">Welcome back</p>
        <h1 className="mt-1 text-2xl font-semibold">Your ACL Academy portal</h1>
        <div className="mt-5 flex items-center gap-3 rounded-xl bg-white/10 p-4">
          <CalendarClock className="size-5 shrink-0 text-accent" aria-hidden />
          <p className="text-sm">Next up: your next class or mock and its Join link appear here.</p>
        </div>
      </section>
      <div className="mt-5 grid gap-5 tab:grid-cols-2">
        <Card>
          <CardTitle className="flex items-center gap-2">
            <Megaphone className="size-4 text-accent" aria-hidden /> Latest notices
          </CardTitle>
          <p className="mt-3 text-sm text-muted">No notices yet.</p>
        </Card>
        <Card>
          <CardTitle className="flex items-center gap-2">
            <MessageCircle className="size-4 text-success" aria-hidden /> Batch WhatsApp group
          </CardTitle>
          <p className="mt-3 text-sm text-muted">Your batch group link appears here.</p>
        </Card>
      </div>
    </>
  );
}
