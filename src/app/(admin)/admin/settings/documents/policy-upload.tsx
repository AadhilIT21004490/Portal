"use client";

import { useRouter } from "next/navigation";
import { toast } from "@/components/kit";
import { FileUploader } from "@/components/upload/file-uploader";
import { setPolicyDocumentAction } from "../actions";

export function PolicyUpload() {
  const router = useRouter();
  return (
    <FileUploader
      ownerType="policy_document"
      maxFiles={1}
      label="Drop the new policy PDF here or click to choose"
      onUploaded={async (file) => {
        const r = await setPolicyDocumentAction(file.id);
        if (!r.ok) throw new Error(r.error);
        toast.success(r.message ?? "Uploaded");
        router.refresh();
      }}
    />
  );
}
