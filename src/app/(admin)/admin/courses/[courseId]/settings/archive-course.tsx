"use client";

import { useRouter } from "next/navigation";
import { Archive } from "lucide-react";
import { ConfirmDialog, toast } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { archiveCourseAction } from "../../actions";

export function ArchiveCourseButton({
  courseId,
  name,
  disabled,
}: {
  courseId: string;
  name: string;
  disabled: boolean;
}) {
  const router = useRouter();
  return (
    <ConfirmDialog
      trigger={
        <Button variant="outline" className="justify-self-start" disabled={disabled}>
          <Archive /> Archive course
        </Button>
      }
      title={`Archive ${name}?`}
      description="It disappears from the dashboard. Its code can then be used by a new course."
      confirmLabel="Archive"
      tone="danger"
      onConfirm={async () => {
        const r = await archiveCourseAction(courseId);
        if (!r.ok) throw new Error(r.error);
        toast.success(r.message ?? "Archived");
        router.push("/admin");
      }}
    />
  );
}
