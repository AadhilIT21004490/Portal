"use client";

import * as React from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import {
  LockOpen,
  MailPlus,
  MoreHorizontal,
  Pencil,
  Plus,
  Power,
  ShieldOff,
  UserCheck,
} from "lucide-react";
import { ConfirmDialog, FormDialog, toast } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import type { ActionResult } from "@/lib/action-result";
import {
  createAdminAction,
  resendInviteAction,
  resetTwoFactorAction,
  setAdminActiveAction,
  unlockAdminAction,
  updateAdminAction,
} from "./actions";

/** Show success as a toast; throw on failure so the dialog stays open with the message. */
function handle(result: ActionResult) {
  if (!result.ok) throw new Error(result.error);
  toast.success(result.message ?? "Saved");
}

function AdminFields({
  name = "",
  email = "",
  phone = "",
}: {
  name?: string;
  email?: string;
  phone?: string;
}) {
  return (
    <>
      <Field label="Full name" name="name" defaultValue={name} required autoComplete="off" />
      <Field
        label="Email"
        name="email"
        type="email"
        defaultValue={email}
        required
        autoComplete="off"
      />
      <Field
        label="Phone (optional)"
        name="phone"
        defaultValue={phone}
        autoComplete="off"
        hint="With country code, e.g. +94 77 123 4567"
      />
    </>
  );
}

export function AddAdminButton() {
  return (
    <FormDialog
      trigger={
        <Button>
          <Plus /> Add admin
        </Button>
      }
      title="Add an admin"
      description="They get an email with a link to set their password, then set up two-factor sign-in. Every admin has full access."
      submitLabel="Send invitation"
      onSubmit={async (data) => handle(await createAdminAction(data))}
    >
      <AdminFields />
    </FormDialog>
  );
}

export interface AdminRowData {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  active: boolean;
  invited: boolean;
  locked: boolean;
  totp: boolean;
  isSelf: boolean;
}

type DialogKey = "edit" | "invite" | "unlock" | "2fa" | "active";

export function AdminRowActions({ admin }: { admin: AdminRowData }) {
  const [dialog, setDialog] = React.useState<DialogKey | null>(null);
  const props = (key: DialogKey) => ({
    open: dialog === key,
    onOpenChange: (o: boolean) => setDialog(o ? key : null),
  });

  return (
    <>
      <Menu.Root modal={false}>
        <Menu.Trigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Actions for ${admin.name}`}>
            <MoreHorizontal />
          </Button>
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            align="end"
            sideOffset={4}
            className="z-50 min-w-52 rounded-xl border border-line bg-white p-1 text-sm shadow-lg"
          >
            <Item icon={Pencil} label="Edit details" onSelect={() => setDialog("edit")} />
            {admin.invited && admin.active && (
              <Item
                icon={MailPlus}
                label="Resend invitation"
                onSelect={() => setDialog("invite")}
              />
            )}
            {admin.locked && (
              <Item icon={LockOpen} label="Unlock sign-in" onSelect={() => setDialog("unlock")} />
            )}
            {admin.totp && !admin.isSelf && (
              <Item icon={ShieldOff} label="Reset two-factor" onSelect={() => setDialog("2fa")} />
            )}
            {!admin.isSelf && (
              <Item
                icon={admin.active ? Power : UserCheck}
                label={admin.active ? "Deactivate" : "Reactivate"}
                onSelect={() => setDialog("active")}
              />
            )}
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>

      <FormDialog
        {...props("edit")}
        title={`Edit ${admin.name}`}
        description="Changing the email changes their sign-in username."
        onSubmit={async (data) => handle(await updateAdminAction(admin.id, data))}
      >
        <AdminFields name={admin.name} email={admin.email} phone={admin.phone ?? ""} />
      </FormDialog>
      <ConfirmDialog
        {...props("invite")}
        title={`Resend invitation to ${admin.email}?`}
        description="Earlier links stop working."
        confirmLabel="Send"
        onConfirm={async () => handle(await resendInviteAction(admin.id))}
      />
      <ConfirmDialog
        {...props("unlock")}
        title={`Unlock ${admin.name}?`}
        description="Clears the failed sign-in count so they can sign in now."
        confirmLabel="Unlock"
        onConfirm={async () => handle(await unlockAdminAction(admin.id))}
      />
      <ConfirmDialog
        {...props("2fa")}
        title={`Reset two-factor for ${admin.name}?`}
        description="Use this if they lost their phone. They are signed out and set up a new authenticator app at next sign-in."
        confirmLabel="Reset two-factor"
        tone="danger"
        onConfirm={async () => handle(await resetTwoFactorAction(admin.id))}
      />
      <ConfirmDialog
        {...props("active")}
        title={admin.active ? `Deactivate ${admin.name}?` : `Reactivate ${admin.name}?`}
        description={
          admin.active
            ? "They are signed out at once and cannot sign in. Their history stays in the audit log."
            : "They can sign in again with their existing password and two-factor."
        }
        confirmLabel={admin.active ? "Deactivate" : "Reactivate"}
        tone={admin.active ? "danger" : "primary"}
        onConfirm={async () => handle(await setAdminActiveAction(admin.id, !admin.active))}
      />
    </>
  );
}

function Item({
  icon: Icon,
  label,
  onSelect,
}: {
  icon: typeof Pencil;
  label: string;
  onSelect: () => void;
}) {
  return (
    <Menu.Item
      onSelect={onSelect}
      className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 outline-none data-highlighted:bg-primary-50"
    >
      <Icon className="size-4 text-primary-400" aria-hidden /> {label}
    </Menu.Item>
  );
}
