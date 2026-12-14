import { FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TableExportName } from "@/server/table-exports";

/**
 * "Excel" download for an admin table (FR-4.6). Pass the page's current
 * filters as `query` so the file holds what the table shows, across all pages.
 */
export function ExportButton({
  table,
  query = {},
  label = "Excel",
}: {
  table: TableExportName;
  query?: Record<string, string | number | undefined | null>;
  label?: string;
}) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v != null && v !== "") params.set(k, String(v));
  const qs = params.toString();
  return (
    <Button variant="outline" asChild>
      <a href={`/api/exports/table/${table}${qs ? `?${qs}` : ""}`} download>
        <FileSpreadsheet /> {label}
      </a>
    </Button>
  );
}
