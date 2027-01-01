"use client";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, type Req, type Res } from "./api/client";
import { useWorkspaceTeam } from "./api/team";
import { useLive } from "./api/session";
import { useCRM } from "./crm";
import { Btn, Section, Table } from "./settings-ui";

const message = (e: unknown) => (e instanceof ApiError ? e.display : "Something went wrong. Try again.");
const when = (iso: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(iso));
const sent = (r: Res<"invitationCreate">) => r.emailSent ? `Invitation emailed to ${r.invitation.email}` : "Invitation saved, but the email could not be sent. Try Resend later.";

/** Administration → Members: invite people by email, and follow up or withdraw what is still open. */
export function StaffInvitations() {
  const live = useLive(), team = useWorkspaceTeam(), client = useQueryClient(), { notify } = useCRM();
  const [error, setError] = useState("");
  const org = live?.session.org.id ?? "";
  const key = ["org", org, "invitations"];
  const list = useQuery({ queryKey: key, enabled: Boolean(live), queryFn: () => api<Res<"invitationList">>("GET", "/v1/invitations") });
  const refresh = () => client.invalidateQueries({ queryKey: key });
  const create = useMutation({ mutationFn: (body: Req<"invitationCreate">) => api<Res<"invitationCreate">>("POST", "/v1/invitations", { body }), onSettled: refresh });
  const resend = useMutation({ mutationFn: (id: string) => api<Res<"invitationResend">>("POST", `/v1/invitations/${id}/resend`), onSettled: refresh });
  const revoke = useMutation({ mutationFn: (id: string) => api("DELETE", `/v1/invitations/${id}`), onSettled: refresh });
  if (!live || !team || team.forbidden || live.session.permissions.admin !== "manage") return null;
  // Only an Owner can invite another Owner; the server enforces this and every other limit.
  const roles = team.roles.filter(r => r.key !== "owner" || live.session.role?.key === "owner");
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget, data = new FormData(form);
    const email = String(data.get("email") ?? "").trim(), roleId = String(data.get("roleId") ?? ""), teamId = String(data.get("teamId") ?? "");
    setError("");
    create.mutate({ email, roleId, ...(teamId ? { teamId } : {}) }, { onSuccess: r => { form.reset(); notify(sent(r)); }, onError: e => setError(message(e)) });
  };
  const items = list.data?.items ?? [];
  return <>
    <Section title="Invite a team member" description="They get an email with a link that works once and expires in 7 days.">
      <form className="settings-form" onSubmit={submit}>
        <div className="settings-fields">
          <label>Email<input name="email" type="email" maxLength={254} required /></label>
          <label>Role<select name="roleId" className="settings-control" required key={roles.length} defaultValue={roles.find(r => r.key === "executive")?.id}>{roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          <label>Team<select name="teamId" className="settings-control" defaultValue=""><option value="">Unassigned</option>{team.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        </div>
        {error && <p role="alert" className="form-error">{error}</p>}
        <div><Btn submit primary disabled={create.isPending || !roles.length}>{create.isPending ? "Sending…" : "Send invitation"}</Btn></div>
      </form>
    </Section>
    <Section title="Pending invitations" description="Invitations that have not been accepted yet.">
      {list.error ? <p role="alert" className="form-error">{message(list.error)}</p>
        : list.isPending ? <p className="settings-muted" role="status">Loading…</p>
        : !items.length ? <p className="settings-muted">No pending invitations.</p>
        : <Table headers={["Email", "Role", "Status", "Actions"]}>{items.map(i => <tr key={i.id}>
            <td><strong>{i.email}</strong>{i.invitedBy && <div className="settings-muted">Invited by {i.invitedBy}</div>}</td>
            <td>{i.role.name}</td>
            <td><span className="settings-status">{i.status === "pending" ? "Pending" : "Expired"}</span><div className="settings-muted">{i.status === "pending" ? "Expires" : "Expired"} {when(i.expiresAt)}</div></td>
            <td><button type="button" className="settings-text-btn" disabled={resend.isPending} aria-label={`Resend invitation to ${i.email}`} onClick={() => resend.mutate(i.id, { onSuccess: r => notify(sent(r)), onError: e => notify(message(e)) })}>Resend</button>
              <button type="button" className="settings-text-btn" disabled={revoke.isPending} aria-label={`Revoke invitation to ${i.email}`} onClick={() => revoke.mutate(i.id, { onSuccess: () => notify("Invitation withdrawn"), onError: e => notify(message(e)) })}>Revoke</button></td>
          </tr>)}</Table>}
    </Section>
  </>;
}

/** Settings → Password page: shows whether the signed-in address is confirmed, and sends the link again. */
export function EmailVerification() {
  const live = useLive(), { notify } = useCRM();
  const send = useMutation({ mutationFn: () => api("POST", "/v1/auth/verify-email/send") });
  if (!live) return null;
  const { email, emailVerified } = live.session.user;
  return <Section title="Email address" description={email}>
    {emailVerified ? <p className="settings-muted">Confirmed.</p>
      : <div className="settings-stack"><p className="settings-muted">Not confirmed yet.</p>
          <div><Btn disabled={send.isPending} onClick={() => send.mutate(undefined, { onSuccess: () => notify("Verification email sent"), onError: e => notify(message(e)) })}>Send verification email</Btn></div></div>}
  </Section>;
}
