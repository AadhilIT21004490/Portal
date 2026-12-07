"use client";

import * as React from "react";
import { useActionState } from "react";
import { ConfirmDialog, toast } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";
import { renderEmail } from "@/server/email/templates";
import { resetTemplateAction, saveTemplateAction } from "../actions";

export function TemplateEditor({
  templateKey,
  subject,
  body,
  actionLabel,
  vars,
  customised,
  footer,
}: {
  templateKey: string;
  subject: string;
  body: string;
  actionLabel?: string;
  vars: string[];
  customised: boolean;
  footer: { email: string; whatsapp: string; website: string };
}) {
  const [state, action] = useActionState(saveTemplateAction, null);
  const [draft, setDraft] = React.useState({ subject, body });
  const sample = Object.fromEntries(
    vars.map((v) => [v, v === "action_url" ? "https://portal.aclacademysl.com/example" : `[${v}]`]),
  );
  const preview = renderEmail({ ...draft, actionLabel }, sample, footer);

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <form action={action} className="grid content-start gap-4" noValidate>
        {state?.ok && <FormMessage tone="success">{state.message}</FormMessage>}
        {state && !state.ok && <FormMessage tone="error">{state.error}</FormMessage>}
        <input type="hidden" name="key" value={templateKey} />
        <Field
          label="Subject"
          name="subject"
          value={draft.subject}
          onChange={(e) => setDraft((d) => ({ ...d, subject: e.target.value }))}
        />
        <div className="grid gap-1.5">
          <Label htmlFor="tpl-body">Message</Label>
          <textarea
            id="tpl-body"
            name="body"
            rows={10}
            value={draft.body}
            onChange={(e) => setDraft((d) => ({ ...d, body: e.target.value }))}
            className="rounded-lg border border-line bg-white px-3 py-2 text-sm"
          />
          <p className="text-xs text-muted">
            Leave a blank line between paragraphs. Placeholders:{" "}
            {vars
              .filter((v) => v !== "action_url")
              .map((v) => (
                <code key={v} className="mr-1 rounded bg-page px-1">{`{{${v}}}`}</code>
              ))}
            {actionLabel && <>The &ldquo;{actionLabel}&rdquo; button is added automatically.</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <SubmitButton>Save template</SubmitButton>
          {customised && (
            <ConfirmDialog
              trigger={
                <Button variant="outline" type="button">
                  Reset to default
                </Button>
              }
              title="Reset this template?"
              description="Your changes are replaced by the default wording."
              confirmLabel="Reset"
              onConfirm={async () => {
                const r = await resetTemplateAction(templateKey);
                if (!r.ok) throw new Error(r.error);
                toast.success(r.message ?? "Reset");
                window.location.reload();
              }}
            />
          )}
        </div>
      </form>
      <div className="grid content-start gap-2">
        <p className="text-sm font-medium">Preview</p>
        <p className="rounded-lg bg-white px-3 py-2 text-sm">
          <span className="text-muted">Subject: </span>
          {preview.subject}
        </p>
        <iframe
          title="Email preview"
          srcDoc={preview.html}
          sandbox=""
          className="h-[28rem] w-full rounded-xl border border-line bg-page"
        />
      </div>
    </div>
  );
}
