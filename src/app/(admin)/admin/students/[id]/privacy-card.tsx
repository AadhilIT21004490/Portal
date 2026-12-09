"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Download, ShieldAlert } from "lucide-react";
import { ConfirmDialog, toast } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { eraseStudentDataAction } from "../actions";

/** NFR-1.7: export a student's data, or erase it on their request. */
export function PrivacyCard({ studentId, name }: { studentId: string; name: string }) {
  const router = useRouter();
  const [typed, setTyped] = React.useState("");
  return (
    <Card className="mt-8 grid gap-3">
      <h2 className="font-semibold">Personal data (PDPA)</h2>
      <p className="text-sm text-muted">
        Under Sri Lanka&apos;s Personal Data Protection Act a student can ask for a copy of their
        data, or for it to be deleted. Both are recorded in the audit log.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <a href={`/api/exports/student/${studentId}`} download>
            <Download /> Download data (JSON)
          </a>
        </Button>
        <ConfirmDialog
          trigger={
            <Button variant="outline" className="border-danger/40 text-danger hover:bg-danger-50">
              <ShieldAlert /> Erase personal data
            </Button>
          }
          onOpenChange={(o) => !o && setTyped("")}
          title={`Erase ${name}'s personal data?`}
          description="Only do this when the student has asked. It cannot be undone."
          confirmLabel="Erase data"
          tone="danger"
          confirmDisabled={typed.trim().toUpperCase() !== "ERASE"}
          onConfirm={async () => {
            const r = await eraseStudentDataAction(studentId, typed);
            if (!r.ok) throw new Error(r.error);
            toast.success(r.message ?? "Erased");
            router.push("/admin/students");
          }}
        >
          <div className="mt-4 grid gap-3 text-sm">
            <ul className="list-disc space-y-1 rounded-lg bg-warning-50 py-2 pr-3 pl-7 text-warning">
              <li>
                Name, email, WhatsApp, ID number, location, registration answers, mock notes,
                feedback and notifications are removed.
              </li>
              <li>Their documents and submitted work are deleted from storage.</li>
              <li>Their sign-in is closed and active enrolments are withdrawn.</li>
              <li>
                Fees, payments, refunds and payment receipts are kept for tax records, without the
                name.
              </li>
            </ul>
            <div className="grid gap-1.5">
              <Label htmlFor="erase-confirm">
                Type <span className="font-mono font-semibold text-ink">ERASE</span> to confirm
              </Label>
              <Input
                id="erase-confirm"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
              />
            </div>
          </div>
        </ConfirmDialog>
      </div>
    </Card>
  );
}
