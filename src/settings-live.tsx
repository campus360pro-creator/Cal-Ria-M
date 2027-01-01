"use client";
import { useState, type FormEvent } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { TeamRole } from "./api/team";
import { api, ApiError, keys, type Req, type Res } from "./api/client";
import type { Session } from "./api/session";
import { useWorkspaceTeam } from "./api/team";
import { usePreferences } from "./api/preferences";
import { useLive } from "./api/session";
import { useLivePipeline } from "./api/config";
import { CheckField } from "./settings-ui";
import { StaffInvitations } from "./settings-staff";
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

/** Settings → Members for a signed-in workspace: the real directory with role, team and deactivate/reactivate, then invitations. */
export function LiveMembers() {
  const team = useWorkspaceTeam(), { notify } = useCRM();
  if (!team) return null;
  const blocked = team.forbidden || Boolean(team.error) || team.loading;
  const change = (userId: string, body: Parameters<typeof team.update.mutate>[0]["body"], done: string) =>
    team.update.mutate({ userId, body }, { onSuccess: () => notify(done), onError: e => notify(message(e)) });
  return <><Section title="Team directory" description={`${team.members.length} members of this workspace`}>
    <State team={team} />
    {!blocked && <Table headers={["Member", "Team", "Role", "Status"]}>{team.members.map(m => {
      const self = m.userId === team.me;
      return <tr key={m.userId}>
        <td><strong>{m.name}</strong><div className="settings-muted">{m.email}</div></td>
        <td><select className="settings-control" aria-label={`Team for ${m.email}`} value={m.teamId ?? ""} onChange={e => change(m.userId, { teamId: e.target.value || null }, "Team updated")}>
          <option value="">Unassigned</option>{team.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></td>
        <td><select className="settings-control" aria-label={`Role for ${m.email}`} value={m.role.id} disabled={self} title={self ? "Ask another administrator to change your own role" : undefined} onChange={e => change(m.userId, { roleId: e.target.value }, "Member role updated")}>
          {team.roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></td>
        <td><span className="settings-status">{m.status === "active" ? "Active" : "Deactivated"}</span>{!self && <button type="button" className="settings-text-btn" onClick={() => change(m.userId, { status: m.status === "active" ? "suspended" : "active" }, m.status === "active" ? "Member deactivated" : "Member reactivated")}>{m.status === "active" ? "Deactivate" : "Reactivate"}</button>}</td>
      </tr>;
    })}</Table>}
  </Section><StaffInvitations /></>;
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

const label = (key: string) => key.charAt(0).toUpperCase() + key.slice(1).replaceAll("_", " ");
type Draft = Pick<TeamRole, "permissions" | "dataScope">;
const OWNER = "owner";

/** Settings → Permissions for a signed-in workspace: the module × level matrix per role, plus each role's data scope. */
export function LivePermissions() {
  const team = useWorkspaceTeam(), { notify } = useCRM();
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  if (!team) return null;
  const blocked = team.forbidden || Boolean(team.error) || team.loading;
  const draftOf = (r: TeamRole): Draft => drafts[r.id] ?? { permissions: r.permissions, dataScope: r.dataScope };
  const dirty = (r: TeamRole) => Boolean(drafts[r.id]) && JSON.stringify(drafts[r.id]) !== JSON.stringify({ permissions: r.permissions, dataScope: r.dataScope });
  const edit = (r: TeamRole, next: Partial<Draft>) => setDrafts(d => ({ ...d, [r.id]: { ...draftOf(r), ...next } }));
  const setCell = (r: TeamRole, module: string, level: string) => {
    const permissions = { ...draftOf(r).permissions } as Record<string, string>;
    if (level === "none") delete permissions[module]; else permissions[module] = level;
    edit(r, { permissions: permissions as Draft["permissions"] });
  };
  const save = (r: TeamRole) => team.setPermissions.mutate({ roleId: r.id, body: draftOf(r) }, {
    onSuccess: () => { setDrafts(d => Object.fromEntries(Object.entries(d).filter(([id]) => id !== r.id))); notify(`${r.name} permissions saved`); },
    onError: e => notify(message(e)),
  });
  return <Section title="Permission matrix" description="What each role can do in every module. Changes apply to members on their next request. The Owner role always has full access.">
    <State team={team} />
    {!blocked && <>
      <Table headers={["Module", ...team.roles.map(r => r.name)]}>
        <tr><td><strong>Data scope</strong><div className="settings-muted">Which records a role sees</div></td>{team.roles.map(r => <td key={r.id}>
          <select className="settings-control" aria-label={`Data scope for ${r.name}`} value={draftOf(r).dataScope} disabled={r.key === OWNER} onChange={e => edit(r, { dataScope: e.target.value as Draft["dataScope"] })}>
            <option value="own">Own records</option><option value="team">Own and team</option><option value="all">Everything</option></select></td>)}</tr>
        {team.modules.map(module => <tr key={module}><td>{label(module)}</td>{team.roles.map(r => <td key={r.id}>
          <select className="settings-control" aria-label={`${r.name}: ${label(module)}`} value={draftOf(r).permissions[module as keyof Draft["permissions"]] ?? "none"} disabled={r.key === OWNER} onChange={e => setCell(r, module, e.target.value)}>
            {team.levels.map(l => <option key={l} value={l}>{label(l)}</option>)}</select></td>)}</tr>)}
        <tr><td />{team.roles.map(r => <td key={r.id}>{r.key !== OWNER && <Btn primary disabled={!dirty(r) || team.setPermissions.isPending} onClick={() => save(r)}>Save {r.name}</Btn>}</td>)}</tr>
      </Table>
      <p className="settings-muted">{team.roles.map(r => `${r.name}: ${r.memberCount} member${r.memberCount === 1 ? "" : "s"}`).join(" · ")}</p>
    </>}
  </Section>;
}

/** Settings → Notifications for a signed-in user: the switches are the user's own, saved on the server. */
export function LiveNotificationPreferences() {
  const prefs = usePreferences(), { notify } = useCRM();
  if (!prefs) return null;
  const n = prefs.data?.notifications;
  const set = (key: "inApp" | "email" | "taskReminders" | "assignments", on: boolean, done: string) =>
    prefs.save.mutate({ notifications: { [key]: on } }, { onSuccess: () => notify(done), onError: e => notify(message(e)) });
  return <Section title="Notification preferences" description="Your own choices; they follow you across workspaces.">
    {prefs.error ? <p role="alert" className="form-error">{message(prefs.error)}</p> : !n ? <p className="settings-muted" role="status">Loading…</p> :
      <div className="settings-form">
        <CheckField checked={n.inApp} onChange={on => set("inApp", on, "In-app notifications saved")}>In-app notifications (the bell)</CheckField>
        <CheckField checked={n.assignments} onChange={on => set("assignments", on, "Assignment preference saved")}>New record assignments</CheckField>
        <CheckField checked={n.taskReminders} onChange={on => set("taskReminders", on, "Reminder preference saved")}>Follow-up reminders</CheckField>
        <CheckField checked={n.email} onChange={on => set("email", on, "Email preference saved")}>Email notifications (sent once email is set up)</CheckField>
      </div>}
  </Section>;
}

const CATEGORIES = [["open", "Open"], ["won", "Won"], ["lost", "Lost"], ["on_hold", "On hold"]] as const;

/** Settings → Pipelines for a signed-in business unit: the real stages, edited through the API. */
export function LivePipelines() {
  const pipe = useLivePipeline(), { notify } = useCRM();
  const [editing, setEditing] = useState(""), [removing, setRemoving] = useState(""), [error, setError] = useState("");
  if (!pipe) return null;
  const stages = pipe.pipeline?.stages ?? [];
  const run = (action: () => Promise<unknown>, done: string) => { setError(""); action().then(() => notify(done), e => setError(message(e))); };
  const move = (index: number, by: -1 | 1) => {
    const ids = stages.map(s => s.id);
    const [id] = ids.splice(index, 1);
    ids.splice(index + by, 0, id!);
    run(() => pipe.reorder(ids), "Stage moved");
  };
  return <Section title="Pipeline stages" description="Changes apply to this business unit's lead pipeline. Removing a stage moves its leads to another stage.">
    {pipe.error ? <p role="alert" className="form-error">{message(pipe.error)}</p> : pipe.loading ? <p className="settings-muted" role="status">Loading…</p> :
      <div className="settings-stack">
        <div className="settings-list">{stages.map((stage, index) => <div className="settings-line" key={stage.id}>
          {editing === stage.id
            ? <form className="settings-inline" onSubmit={e => { e.preventDefault(); const name = String(new FormData(e.currentTarget).get("name") ?? "").trim(); if (name) run(() => pipe.update(stage.id, { name }).then(() => setEditing("")), "Stage renamed"); }}>
                <input name="name" aria-label={`New name for ${stage.name}`} defaultValue={stage.name} maxLength={60} required autoFocus /><Btn submit primary disabled={pipe.busy}>Save</Btn><Btn onClick={() => setEditing("")}>Cancel</Btn></form>
            : <div className="settings-inline"><span className="settings-status">{index + 1}</span><strong>{stage.name}</strong>
                <select className="settings-control" aria-label={`Category of ${stage.name}`} value={stage.category} disabled={pipe.busy} onChange={e => run(() => pipe.update(stage.id, { category: e.target.value as typeof stage.category }), "Stage category saved")}>{CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>}
          <div className="settings-inline">
            <Btn disabled={index === 0 || pipe.busy} onClick={() => move(index, -1)}>Up</Btn>
            <Btn disabled={index === stages.length - 1 || pipe.busy} onClick={() => move(index, 1)}>Down</Btn>
            <Btn onClick={() => setEditing(stage.id)}>Rename</Btn>
            <Btn disabled={stages.length < 2 || pipe.busy} onClick={() => setRemoving(removing === stage.id ? "" : stage.id)}>Remove</Btn>
          </div>
          {removing === stage.id && <form className="settings-inline" onSubmit={e => { e.preventDefault(); const to = String(new FormData(e.currentTarget).get("moveTo") ?? ""); run(() => pipe.remove(stage.id, to).then(() => setRemoving("")), "Stage removed"); }}>
            <label>Move its leads to<select name="moveTo" className="settings-control" defaultValue={stages.find(s => s.id !== stage.id)?.id}>{stages.filter(s => s.id !== stage.id).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            <Btn submit primary disabled={pipe.busy}>Remove stage</Btn><Btn onClick={() => setRemoving("")}>Cancel</Btn></form>}
        </div>)}</div>
        <form className="settings-form" onSubmit={e => { e.preventDefault(); const form = e.currentTarget, name = String(new FormData(form).get("stage") ?? "").trim(); if (name) run(() => pipe.add({ name, category: "open" }).then(() => form.reset()), `${name} stage added`); }}>
          <label>New stage<input name="stage" maxLength={60} required /></label>
          {error && <p role="alert" className="form-error">{error}</p>}
          <div><Btn submit primary disabled={pipe.busy}>Add stage</Btn></div>
        </form>
      </div>}
  </Section>;
}

const ZONES = [["Asia/Kolkata", "India Standard Time"], ["Asia/Dubai", "Gulf Standard Time"], ["Asia/Singapore", "Singapore Time"]] as const;
const LOCALES = [["en-IN", "English (India)"], ["hi-IN", "Hindi (India)"], ["te-IN", "Telugu (India)"]] as const;
/** The offered choices, plus whatever the server already holds. */
const withCurrent = (options: readonly (readonly [string, string])[], current: string) => options.some(([value]) => value === current) ? options : [...options, [current, current] as const];

/** Settings → Workspace for a signed-in business unit: its display name and regional format. */
export function LiveWorkspace() {
  const live = useLive(), client = useQueryClient(), { notify } = useCRM();
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: (a: { id: string; version: number; body: Req<"businessUnitUpdate"> }) => api<Res<"businessUnitUpdate">>("PATCH", `/v1/business-units/${a.id}`, { body: a.body, ifMatch: a.version }),
    onSettled: () => client.invalidateQueries({ queryKey: keys.units(live?.session.org.id ?? "") }),
  });
  if (!live) return null;
  const { unit } = live, readOnly = live.session.permissions.settings !== "manage";
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget), text = (key: string) => String(form.get(key) ?? "").trim();
    setError("");
    save.mutate({ id: unit.id, version: unit.rowVersion, body: { displayName: text("brand") || null, timezone: text("timezone"), locale: text("locale") } }, { onSuccess: () => notify("Business details saved"), onError: e => setError(message(e)) });
  };
  return <Section title="Business details" description={`${live.session.org.name} · ${unit.industry.name}`}>
    <form className="settings-form" key={unit.id + unit.rowVersion} onSubmit={submit}>
      <div className="settings-fields">
        <label>Display name<input name="brand" defaultValue={unit.displayName ?? ""} placeholder={unit.name} maxLength={80} disabled={readOnly} /></label>
        <label>Time zone<select name="timezone" defaultValue={unit.timezone} disabled={readOnly}>{withCurrent(ZONES, unit.timezone).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
        <label>Language and number format<select name="locale" defaultValue={unit.locale} disabled={readOnly}>{withCurrent(LOCALES, unit.locale).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
      </div>
      {error && <p role="alert" className="form-error">{error}</p>}
      {readOnly ? <p className="settings-muted">Only an owner or administrator can change these.</p> : <div><Btn submit primary disabled={save.isPending}>Save details</Btn></div>}
    </form>
  </Section>;
}

/** Administration → Audit log for a signed-in workspace: who did what, newest first. */
export function LiveAuditLog() {
  const live = useLive(), team = useWorkspaceTeam();
  const log = useInfiniteQuery({
    queryKey: ["org", live?.session.org.id ?? "", "audit"], enabled: Boolean(live), staleTime: 0, initialPageParam: "",
    queryFn: ({ pageParam }) => api<Res<"auditList">>("GET", "/v1/audit", { query: { limit: 50, cursor: pageParam } }),
    getNextPageParam: last => last.nextCursor ?? undefined,
  });
  if (!live) return null;
  const items = log.data?.pages.flatMap(p => p.items) ?? [];
  const nameOf = (id: string | null) => id ? team?.members.find(m => m.userId === id)?.name ?? "Former member" : "System";
  const words = (text: string) => label(text.replaceAll(".", " ").replaceAll("_", " "));
  const when = (iso: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: live.unit.timezone }).format(new Date(iso));
  return <Section title="Audit log" description="Changes and sign-ins in this workspace, newest first. Entries cannot be edited or deleted.">
    {log.error ? <p role="alert" className="form-error">{(log.error as { status?: number }).status === 403 ? "Only an owner or administrator can see the audit log." : message(log.error)}</p> : log.isPending ? <p className="settings-muted" role="status">Loading…</p> : <div className="settings-stack">
      <Table headers={["When", "Who", "What"]}>{items.map(i => <tr key={i.id}><td>{when(i.at)}</td><td>{nameOf(i.actorId)}</td><td>{words(i.action)}</td></tr>)}</Table>
      {log.hasNextPage && <div><Btn disabled={log.isFetchingNextPage} onClick={() => void log.fetchNextPage()}>Show older entries</Btn></div>}
    </div>}
  </Section>;
}

/** Settings → Password: the signed-in person's own. Every other device is signed out. */
export function ChangePassword() {
  const client = useQueryClient(), { notify } = useCRM();
  const [error, setError] = useState("");
  const change = useMutation({ mutationFn: (body: Req<"changePassword">) => api<Session>("POST", "/v1/auth/password", { body }) });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget, data = new FormData(form), text = (key: string) => String(data.get(key) ?? "");
    setError("");
    if (text("next") !== text("confirm")) return setError("The two new passwords must match.");
    change.mutate({ currentPassword: text("current"), newPassword: text("next") }, {
      onSuccess: () => { form.reset(); void client.invalidateQueries({ queryKey: keys.me }); notify("Password changed. Other devices are signed out."); },
      onError: e => setError(message(e)),
    });
  };
  return <Section title="Change your password" description="You stay signed in here; every other device is signed out.">
    <form className="settings-form" onSubmit={submit}>
      <label>Current password<input name="current" type="password" autoComplete="current-password" required /></label>
      <label>New password<input name="next" type="password" autoComplete="new-password" minLength={8} maxLength={200} required /></label>
      <label>Confirm new password<input name="confirm" type="password" autoComplete="new-password" minLength={8} maxLength={200} required /></label>
      {error && <p role="alert" className="form-error">{error}</p>}
      <div><Btn submit primary disabled={change.isPending}>Change password</Btn></div>
    </form>
  </Section>;
}
