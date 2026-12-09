"use client";

import * as React from "react";
import { Download, Trash2 } from "lucide-react";
import { requestErasureAction } from "@/app/(student)/portal/actions";
import { ConfirmDialog, toast } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";

/** NFR-1.7: a student downloads their data or asks ACL to delete it. */
export function MyDataCard() {
  const [sent, setSent] = React.useState(false);
  return (
    <Card className="tab:col-span-2">
      <CardTitle>Your data</CardTitle>
      <p className="mt-2 text-sm text-muted">
        Download a copy of the personal data ACL holds about you, or ask ACL to delete it. Payment
        records are kept for tax purposes, without your name.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <a href="/api/me/data" download>
            <Download /> Download my data
          </a>
        </Button>
        <ConfirmDialog
          trigger={
            <Button variant="outline" disabled={sent}>
              <Trash2 /> {sent ? "Deletion requested" : "Ask ACL to delete my data"}
            </Button>
          }
          title="Ask ACL to delete your data?"
          description="ACL will contact you to confirm. Once your data is deleted you can no longer sign in, and your course access ends."
          confirmLabel="Send request"
          tone="danger"
          onConfirm={async () => {
            const r = await requestErasureAction();
            if (!r.ok) throw new Error(r.error);
            setSent(true);
            toast.success(r.message ?? "Request sent");
          }}
        />
      </div>
    </Card>
  );
}
