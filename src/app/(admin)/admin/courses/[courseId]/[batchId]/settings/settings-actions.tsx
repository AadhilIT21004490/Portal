"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Archive, CheckCircle2, Pencil } from "lucide-react";
import { ConfirmDialog, toast } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { archiveBatchAction, closeBatchAction, updateBatchAction } from "../../../actions";
import { BatchDialog, type BatchCourseInfo, type BatchValues } from "../../../batch-dialog";

export function BatchSettingsActions({
  course,
  values,
  batchId,
  word,
  completed,
}: {
  course: BatchCourseInfo;
  values: BatchValues;
  batchId: string;
  word: "batch" | "session";
  completed: boolean;
}) {
  const router = useRouter();
  return (
    <>
      <BatchDialog
        course={course}
        values={values}
        title={`Edit ${values.code}`}
        action={updateBatchAction.bind(null, course.id, batchId)}
        trigger={
          <Button variant="outline">
            <Pencil /> Edit
          </Button>
        }
      />
      {!completed && (
        <ConfirmDialog
          trigger={
            <Button variant="outline">
              <CheckCircle2 /> Close {word}
            </Button>
          }
          title={`Close ${values.code}?`}
          description={`Marks the ${word} as Completed. You can reopen it by editing its status.`}
          confirmLabel={`Close ${word}`}
          onConfirm={async () => {
            const r = await closeBatchAction(course.id, batchId);
            if (!r.ok) throw new Error(r.error);
            toast.success(r.message ?? "Closed");
            router.refresh();
          }}
        />
      )}
      <ConfirmDialog
        trigger={
          <Button variant="ghost">
            <Archive /> Archive
          </Button>
        }
        title={`Archive ${values.code}?`}
        description={`For a ${word} created by mistake. It disappears from the course page; nothing is deleted and the audit log keeps it.`}
        confirmLabel="Archive"
        tone="danger"
        onConfirm={async () => {
          const r = await archiveBatchAction(course.id, batchId);
          if (!r.ok) throw new Error(r.error);
          toast.success(r.message ?? "Archived");
          router.push(`/admin/courses/${course.id}`);
        }}
      />
    </>
  );
}
