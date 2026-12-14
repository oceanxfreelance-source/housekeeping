"use client";
import { KeyRound, Pause, Pencil, Play, Trash2, UserPlus } from "lucide-react";
import { ActionForm, FormActions, FormField, SubmitButton } from "@/components/ui/action-form";
import { ActionButton } from "@/components/ui/action-button";
import { Button } from "@/components/ui/button";
import { DialogButton, useCloseDialog } from "@/components/ui/dialog-button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { addStaff, removeStaff, resetStaffPassword, setStaffActive, updateStaff } from "@/lib/actions/team";
import { STAFF_ROLE } from "@/lib/constants";
import type { TeamMember } from "@/lib/types";

function RoleSelect({ value }: { value?: string }) {
  return (
    <Select id="role" name="role" defaultValue={value ?? "housekeeping"}>
      {Object.entries(STAFF_ROLE).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
    </Select>
  );
}

function AddStaffForm() {
  const close = useCloseDialog();
  return (
    <ActionForm action={addStaff} onSuccess={close}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField name="display_name" label="Name" required><Input id="display_name" name="display_name" placeholder="e.g. Mariyam" autoComplete="off" /></FormField>
        <FormField name="role" label="Role"><RoleSelect /></FormField>
        <FormField name="email" label="Login email" required hint="They sign in at the same address as you">
          <Input id="email" name="email" type="email" autoComplete="off" placeholder="mariyam@yourhotel.com" />
        </FormField>
        <FormField name="password" label="Temporary password" required hint="At least 8 characters. Share it with them privately.">
          <Input id="password" name="password" type="text" autoComplete="new-password" />
        </FormField>
        <FormField name="phone" label="Phone" className="sm:col-span-2"><Input id="phone" name="phone" type="tel" placeholder="+960 …" /></FormField>
      </div>
      <FormActions>
        <Button variant="secondary" onClick={close}>Cancel</Button>
        <SubmitButton variant="accent"><UserPlus />Create staff account</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}

export function AddStaffButton() {
  return (
    <DialogButton title="Add a team member" description="They get their own login and a simple staff app for tasks and guest requests. They can't see guest details, reports, billing or settings." label={<><UserPlus />Add staff</>} variant="accent" size="lg">
      <AddStaffForm />
    </DialogButton>
  );
}

function EditStaffForm({ member }: { member: TeamMember }) {
  const close = useCloseDialog();
  return (
    <ActionForm action={updateStaff.bind(null, member.id)} onSuccess={close}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField name="display_name" label="Name" required><Input id="display_name" name="display_name" defaultValue={member.display_name} /></FormField>
        <FormField name="role" label="Role"><RoleSelect value={member.role} /></FormField>
        <FormField name="phone" label="Phone" className="sm:col-span-2"><Input id="phone" name="phone" type="tel" defaultValue={member.phone ?? ""} /></FormField>
      </div>
      <FormActions>
        <Button variant="secondary" onClick={close}>Cancel</Button>
        <SubmitButton>Save</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}

function PasswordForm({ member }: { member: TeamMember }) {
  const close = useCloseDialog();
  return (
    <ActionForm action={resetStaffPassword.bind(null, member.id)} onSuccess={close}>
      <FormField name="password" label="New password" hint="At least 8 characters"><Input id="password" name="password" type="text" autoComplete="new-password" /></FormField>
      <FormActions>
        <Button variant="secondary" onClick={close}>Cancel</Button>
        <SubmitButton>Set password</SubmitButton>
      </FormActions>
    </ActionForm>
  );
}

export function StaffRow({ member, email, stats }: { member: TeamMember; email: string | null; stats: { tasks: number; requests: number } }) {
  const initials = member.display_name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <div className={`flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${member.active ? "bg-ocean-100 text-ocean-800" : "bg-navy-100 text-navy-400"}`}>{initials}</div>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-medium text-navy-900">
            {member.display_name}
            <Badge tone={member.role === "maintenance" ? "orange" : member.role === "supervisor" ? "violet" : "sky"}>{STAFF_ROLE[member.role].label}</Badge>
            {!member.active && <Badge tone="slate">Paused</Badge>}
          </p>
          <p className="truncate text-xs text-navy-500">{email ?? "—"}{member.phone ? ` · ${member.phone}` : ""}</p>
          <p className="text-xs text-navy-400">Last 30 days: {stats.tasks} cleaning{stats.tasks === 1 ? "" : "s"} · {stats.requests} request{stats.requests === 1 ? "" : "s"} done</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <DialogButton title={`Edit ${member.display_name}`} label={<><Pencil />Edit</>} variant="secondary" buttonSize="sm"><EditStaffForm member={member} /></DialogButton>
        <DialogButton title={`New password for ${member.display_name}`} label={<><KeyRound />Password</>} variant="secondary" buttonSize="sm" size="sm"><PasswordForm member={member} /></DialogButton>
        <ActionButton size="sm" variant="secondary" action={setStaffActive.bind(null, member.id, !member.active)}>
          {member.active ? <><Pause />Pause</> : <><Play />Resume</>}
        </ActionButton>
        <ActionButton size="sm" variant="outline-danger" action={removeStaff.bind(null, member.id)}
          confirm={{ title: `Remove ${member.display_name}?`, description: "Their login is deleted. Work they already completed stays in your history.", confirmLabel: "Remove", danger: true }}>
          <Trash2 />Remove
        </ActionButton>
      </div>
    </li>
  );
}
