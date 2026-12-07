"use client";

import * as React from "react";
import { Archive, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ConfirmDialog,
  DropZone,
  FileChip,
  FormDialog,
  PillTabs,
  StackTable,
  StatusTag,
  toast,
  UnderlineTabs,
  WhatsAppLink,
  type StackColumn,
} from "@/components/kit";
import { formatMoney } from "@/lib/money";

interface Row {
  id: string;
  name: string;
  location: string;
  whatsapp: string;
  fee: string;
  paid: string;
  balance: string;
  status: string;
}

const ROWS: Row[] = [
  {
    id: "1",
    name: "Nimal Perera",
    location: "Colombo",
    whatsapp: "+94771234567",
    fee: "50000",
    paid: "50000",
    balance: "0",
    status: "Paid",
  },
  {
    id: "2",
    name: "Fathima Rizvi",
    location: "Riyadh",
    whatsapp: "+966501234567",
    fee: "50000",
    paid: "25000",
    balance: "25000",
    status: "Part paid",
  },
  {
    id: "3",
    name: "Kasun Silva",
    location: "Dubai",
    whatsapp: "+971501234567",
    fee: "50000",
    paid: "20000",
    balance: "30000",
    status: "Overdue",
  },
];

const COLUMNS: StackColumn<Row>[] = [
  { key: "name", header: "Name", cell: (r) => r.name, primary: true },
  { key: "location", header: "Location", cell: (r) => r.location },
  { key: "whatsapp", header: "WhatsApp", cell: (r) => <WhatsAppLink phone={r.whatsapp} /> },
  { key: "fee", header: "Total fee", cell: (r) => formatMoney(r.fee, "LKR"), align: "right" },
  { key: "paid", header: "Paid", cell: (r) => formatMoney(r.paid, "LKR"), align: "right" },
  { key: "balance", header: "Balance", cell: (r) => formatMoney(r.balance, "LKR"), align: "right" },
  { key: "status", header: "Status", cell: (r) => <StatusTag>{r.status}</StatusTag> },
];

export function InteractiveDemos() {
  const [pill, setPill] = React.useState("fees");
  const [tab, setTab] = React.useState("schedule");
  const [files, setFiles] = React.useState<File[]>([]);

  return (
    <>
      <Section title="PillTabs and UnderlineTabs">
        <PillTabs
          aria-label="Payment views"
          value={pill}
          onValueChange={setPill}
          items={[
            { value: "fees", label: "Fees by student" },
            { value: "uploads", label: "Student uploads", count: 2 },
            { value: "overdue", label: "Overdue", count: 1 },
            { value: "history", label: "Payment history" },
          ]}
        />
        <div className="mt-4">
          <UnderlineTabs
            aria-label="Candidate"
            value={tab}
            onValueChange={setTab}
            items={[
              { value: "schedule", label: "Mock schedule" },
              { value: "reports", label: "Interview reports" },
              { value: "materials", label: "Study materials" },
              { value: "payments", label: "Payments" },
              { value: "details", label: "Details" },
            ]}
          />
        </div>
      </Section>

      <Section title="StackTable: cards under 600 px (NFR-4.1)">
        <StackTable
          caption="Sample students"
          columns={COLUMNS}
          rows={ROWS}
          rowKey={(r) => r.id}
          footer={{
            name: "Totals",
            fee: formatMoney("150000", "LKR"),
            paid: formatMoney("95000", "LKR"),
            balance: formatMoney("55000", "LKR"),
          }}
        />
      </Section>

      <Section title="DropZone with 10-file limit (FR-5.2)">
        <DropZone
          existingCount={files.length}
          onFiles={(f) => {
            setFiles((prev) => [...prev, ...f]);
            toast.success(`${f.length} file${f.length === 1 ? "" : "s"} added`);
          }}
        />
        {files.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {files.map((f, i) => (
              <FileChip
                key={`${f.name}-${i}`}
                name={f.name}
                size={f.size}
                onRemove={() => setFiles((prev) => prev.filter((_, j) => j !== i))}
              />
            ))}
          </div>
        )}
      </Section>

      <Section title="FormDialog, ConfirmDialog and Toast">
        <div className="flex flex-wrap gap-3">
          <FormDialog
            trigger={
              <Button>
                <Plus /> Add batch
              </Button>
            }
            title="Add batch"
            description="Demo only: nothing is saved."
            onSubmit={async (data) => {
              const code = String(data.get("code") ?? "").trim();
              if (!code) throw new Error("Batch code is required");
              await new Promise((r) => setTimeout(r, 400));
              toast.success(`Batch ${code} created (demo)`);
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="code">Batch code</Label>
              <Input id="code" name="code" placeholder="B13" />
            </div>
          </FormDialog>
          <ConfirmDialog
            trigger={
              <Button variant="outline">
                <Archive /> Archive student
              </Button>
            }
            title="Archive this student?"
            description="The record is archived, not deleted, and can be restored (NFR-5.3)."
            confirmLabel="Archive"
            tone="danger"
            onConfirm={() => {
              toast("Student archived (demo)");
            }}
          />
          <Button variant="accent" onClick={() => toast.error("Something needs attention")}>
            Show toast
          </Button>
        </div>
      </Section>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold tracking-wide text-muted uppercase">{title}</h2>
      {children}
    </section>
  );
}
