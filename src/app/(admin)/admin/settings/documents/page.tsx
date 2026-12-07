import { FileChip } from "@/components/kit";
import { Card, CardTitle } from "@/components/ui/card";
import { FormMessage } from "@/components/ui/form-message";
import { formatDateTime } from "@/lib/dates";
import { requireAdmin } from "@/server/auth/guards";
import { getFileMeta } from "@/server/services/files";
import { getPolicyDocumentId } from "@/server/services/settings";
import { storageConfigured } from "@/server/storage/s3";
import { PolicyUpload } from "./policy-upload";

export const metadata = { title: "Documents" };

/** Terms and refund policy linked from the registration forms (FR-16.7, O-4). */
export default async function DocumentsPage() {
  await requireAdmin();
  const id = await getPolicyDocumentId();
  const file = id ? await getFileMeta(id) : null;
  return (
    <Card>
      <CardTitle>Terms and refund policy</CardTitle>
      <p className="mt-1 text-sm text-muted">
        Applicants must accept this document on the registration form. Uploading a new version
        replaces the link; old versions stay in storage and the audit log.
      </p>
      <div className="mt-4 grid gap-4">
        {file ? (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <FileChip
              name={file.name}
              size={file.size ?? undefined}
              href={`/api/files/${file.id}`}
            />
            <span className="text-muted">Uploaded {formatDateTime(file.updatedAt)}</span>
          </div>
        ) : (
          <p className="text-sm text-muted">No document uploaded yet.</p>
        )}
        {storageConfigured() ? (
          <PolicyUpload />
        ) : (
          <FormMessage tone="error">
            File storage is not configured yet. Set the S3_* variables (see .env.example).
          </FormMessage>
        )}
      </div>
    </Card>
  );
}
