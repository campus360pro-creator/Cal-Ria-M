"use client";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { Building2 } from "lucide-react";
import { api, ApiError, type Res } from "./api/client";
import { Btn } from "./settings-ui";
import "./settings.css";

export type AccountAction = "invite" | "reset" | "verify";

const TITLES: Record<AccountAction, string> = { invite: "Join your team", reset: "Set a new password", verify: "Confirm your email" };
const message = (e: unknown) => (e instanceof ApiError ? e.display : "Something went wrong. Try again.");
/** Field errors of a validation failure read better than its general message. */
const reason = (e: unknown) => {
  const details = e instanceof ApiError ? e.details : undefined;
  return Array.isArray(details) && details.length ? details.map((d: { message: string }) => d.message).join(" ") : message(e);
};

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return <main className="gate account-gate">
    <div className="settings-auth-panel">
      <div className="settings-auth-brand"><span><Building2 size={16} /></span>Cal-Ria-M</div>
      <section className="settings-section">
        <header><h1>{title}</h1></header>
        <div className="settings-section-body">{children}</div>
      </section>
    </div>
  </main>;
}

function Passwords({ label, busy, error, submitText, onPassword, children }: { label: string; busy: boolean; error: string; submitText: string; onPassword: (password: string, data: FormData) => void; children?: ReactNode }) {
  const [mismatch, setMismatch] = useState(false);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget), password = String(data.get("password") ?? "");
    const wrong = data.has("confirm") && password !== String(data.get("confirm"));
    setMismatch(wrong);
    if (!wrong) onPassword(password, data);
  };
  const existing = label === "Your password";
  return <form className="settings-form" onSubmit={submit}>
    {children}
    <label>{label}<input name="password" type="password" autoComplete={existing ? "current-password" : "new-password"} minLength={8} maxLength={200} required /></label>
    {!existing && <label>Confirm password<input name="confirm" type="password" autoComplete="new-password" minLength={8} maxLength={200} required /></label>}
    {(mismatch || error) && <p role="alert" className="form-error">{mismatch ? "The two passwords must match." : error}</p>}
    <div><Btn submit primary disabled={busy}>{busy ? "Please wait…" : submitText}</Btn></div>
  </form>;
}

const Home = () => <p><Link className="settings-text-btn" href="/">Go to Cal-Ria-M</Link></p>;

function Invite({ token }: { token: string }) {
  const [invite, setInvite] = useState<Res<"invitationOpen">>();
  const [error, setError] = useState(""), [dead, setDead] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => {
    api<Res<"invitationOpen">>("POST", "/v1/auth/invitations/open", { body: { token } }).then(setInvite, e => setDead(message(e)));
  }, [token]);
  if (dead) return <><p role="alert" className="form-error">{dead}</p><Home /></>;
  if (!invite) return <p role="status" className="settings-muted">Checking your invitation…</p>;
  const accept = (password: string, data: FormData) => {
    const name = String(data.get("name") ?? "").trim();
    setBusy(true); setError("");
    api("POST", "/v1/auth/invitations/accept", { body: { token, password, ...(name ? { name } : {}) } })
      .then(() => window.location.assign("/"), e => { setError(reason(e)); setBusy(false); });
  };
  return <div className="settings-stack">
    <p>You are invited to <strong>{invite.organisation}</strong> as <strong>{invite.role}</strong>, for {invite.email}.</p>
    <Passwords label={invite.account === "sign_in" ? "Your password" : "Choose a password"} busy={busy} error={error} submitText={invite.account === "create" ? "Create account and join" : "Join"} onPassword={accept}>
      {invite.account === "create" && <label>Full name<input name="name" autoComplete="name" maxLength={120} required /></label>}
    </Passwords>
  </div>;
}

function Reset({ token }: { token: string }) {
  const [error, setError] = useState(""), [busy, setBusy] = useState(false), [done, setDone] = useState(false);
  if (done) return <><p role="status">Your password is changed. Sign in with the new one.</p><Home /></>;
  return <Passwords label="New password" busy={busy} error={error} submitText="Save new password" onPassword={password => {
    setBusy(true); setError("");
    api("POST", "/v1/auth/reset-password", { body: { token, password } }).then(() => setDone(true), e => setError(reason(e))).finally(() => setBusy(false));
  }} />;
}

/** A button, not an automatic call: mail scanners open links, and the link works only once. */
function Verify({ token }: { token: string }) {
  const [error, setError] = useState(""), [busy, setBusy] = useState(false), [done, setDone] = useState(false);
  if (done) return <><p role="status">Your email address is confirmed.</p><Home /></>;
  return <div className="settings-stack">
    {error && <p role="alert" className="form-error">{error}</p>}
    <div><Btn primary disabled={busy} onClick={() => {
      setBusy(true); setError("");
      api("POST", "/v1/auth/verify-email", { body: { token } }).then(() => setDone(true), e => setError(message(e))).finally(() => setBusy(false));
    }}>Confirm my email</Btn></div>
    {error && <Home />}
  </div>;
}

export function AccountLink({ action }: { action: AccountAction }) {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setToken(window.location.hash.slice(1));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const Step = action === "invite" ? Invite : action === "reset" ? Reset : Verify;
  return <Frame title={TITLES[action]}>
    {token === null ? <p role="status" className="settings-muted">Loading…</p>
      : token ? <Step key={token} token={token} />
      : <><p role="alert" className="form-error">This link is incomplete. Open it again from your email.</p><Home /></>}
  </Frame>;
}
