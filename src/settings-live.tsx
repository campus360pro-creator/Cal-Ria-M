"use client";
import { useState, type FormEvent } from "react";
import { ApiError } from "./api/client";
import { useWorkspaceTeam } from "./api/team";
import { useCRM } from "./crm";
import { Btn, Section, Table } from "./settings-ui";

const message = (e: unknown) => (e instanceof ApiError ? e.display : "Something went wrong. Try again.");

/** Shown instead of the table while loading, or when the API says no. */
function State({ team }: { team: NonNullable<ReturnType<typeof useWorkspaceTeam>> }) {
  if (team.forbidden) return <p className="settings-muted" role="status">You need the Administration permission to see this.</p>;
  if (team.error) return <p role="alert" className="form-error">{message(team.error)}</p>;
  if (team.loading) return <p className="settings-muted" role="status">Loading…</p>;
  return null;
}

/** Settings → Members for a signed-in workspace: the real directory with role, team and suspend/reactivate. */
export function LiveMembers() {
  const team = useWorkspaceTeam(), { notify } = useCRM();
  if (!team) return null;
  const blocked = team.forbidden || Boolean(team.error) || team.loading;
  const change = (userId: string, body: Parameters<typeof team.update.mutate>[0]["body"], done: string) =>
    team.update.mutate({ userId, body }, { onSuccess: () => notify(done), onError: e => notify(message(e)) });
  return <Section title="Team directory" description={`${team.members.length} members of this workspace`}>
    <State team={team} />
    {!blocked && <Table headers={["Member", "Team", "Role", "Status"]}>{team.members.map(m => {
      const self = m.userId === team.me;
      return <tr key={m.userId}>
        <td><strong>{m.name}</strong><div className="settings-muted">{m.email}</div></td>
        <td><select className="settings-control" aria-label={`Team for ${m.email}`} value={m.teamId ?? ""} onChange={e => change(m.userId, { teamId: e.target.value || null }, "Team updated")}>
          <option value="">Unassigned</option>{team.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></td>
        <td><select className="settings-control" aria-label={`Role for ${m.email}`} value={m.role.id} disabled={self} title={self ? "Ask another administrator to change your own role" : undefined} onChange={e => change(m.userId, { roleId: e.target.value }, "Member role updated")}>
          {team.roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></td>
        <td><span className="settings-status">{m.status === "active" ? "Active" : "Suspended"}</span>{!self && <button type="button" className="settings-text-btn" onClick={() => change(m.userId, { status: m.status === "active" ? "suspended" : "active" }, m.status === "active" ? "Member suspended" : "Member reactivated")}>{m.status === "active" ? "Suspend" : "Reactivate"}</button>}</td>
      </tr>;
    })}</Table>}
    <p className="settings-muted">Invitations need an email provider and are not available yet.</p>
  </Section>;
}

/** Settings → Teams for a signed-in workspace. The department is free text. */
export function LiveTeams() {
  const team = useWorkspaceTeam(), { notify } = useCRM();
  const [error, setError] = useState("");
  if (!team) return null;
  const blocked = team.forbidden || Boolean(team.error) || team.loading;
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget, data = new FormData(form);
    const name = String(data.get("name") ?? "").trim(), department = String(data.get("department") ?? "").trim();
    setError("");
    team.createTeam.mutate({ name, ...(department ? { department } : {}) }, { onSuccess: () => { form.reset(); notify("Team created"); }, onError: e => setError(message(e)) });
  };
  return <Section title="Teams and departments" description="Group members by responsibility.">
    <State team={team} />
    {!blocked && <div className="settings-stack">
      <Table headers={["Team", "Department", "Members"]}>{team.teams.map(t => <tr key={t.id}><td>{t.name}</td><td>{t.department ?? "—"}</td><td>{t.memberCount}</td></tr>)}</Table>
      <form className="settings-form" onSubmit={submit}>
        <div className="settings-fields"><label>Team name<input name="name" required minLength={2} maxLength={80} /></label><label>Department<input name="department" maxLength={80} /></label></div>
        {error && <p role="alert" className="form-error">{error}</p>}
        <div><Btn submit primary disabled={team.createTeam.isPending}>Create team</Btn></div>
      </form>
    </div>}
  </Section>;
}
