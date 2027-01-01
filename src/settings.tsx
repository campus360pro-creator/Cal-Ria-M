"use client";
import { AppearancePanel } from './appearance';
import dynamic from "next/dynamic";


import { Palette,
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Bell, Building2, Check, ChevronRight, Columns3,
  Database, FileText, History, LayoutDashboard, ListTree, Mail, Plug2, Settings2,
  ShieldCheck, Users, Wallet
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCRM, templates, uid } from "./crm";
import { api, ApiError, keys, type Res } from "./api/client";
import { openWorkspaceWithUnit, useSession, type Session } from "./api/session";
import {getPack} from "./business/industry";
import {extractionService, saveBusinessSettings, saveTemplate} from "./business/model";
import { Btn, CheckField, Section, Table } from "./settings-ui";
import { ChangePassword, LiveAuditLog, LiveMembers, LiveNotificationPreferences, LivePermissions, LivePipelines, LiveTeams, LiveWorkspace } from "./settings-live";
import { EmailVerification } from "./settings-staff";
import { useLive } from "./api/session";
import { DEMO } from "./api/mode";
import { pushUnitSettings, type SyncPart } from "./api/config";
import "./settings.css";

type Config = {
  brandName: string;
  timezone: string;
  locale: string;
  navAliases: Record<string, string>;
  widgets: string[];
  hiddenFields: string[];
  fieldOrder: string[];
  objects: { id: string; name: string; relatedTo: string }[];
  digest: boolean;
  assignments: boolean;
  reminders: boolean;
  templates: { id: string; name: string; channel: string; body: string }[];
  directory: { id: string; name: string; email: string; role: string; team: string; status: string }[];
  teams: { id: string; name: string; department: string }[];
  permissions: Record<string, string[]>;
  integrations: Record<string, string>;
  plan: string;
  audit: { id: string; action: string; date: string }[];
};
type Platform = {
  orgs: Record<string, { status: string; plan: string }>;
  features: string[];
  maintenance: boolean;
  supportEmail: string;
  requests: { id: string; title: string; org: string; status: string }[];
  activity: { id: string; title: string; date: string }[];
};
const widgets = ["Leads", "Conversion", "Revenue", "Pipeline", "Activities", "Recommendations"];
const rights = ["View leads", "Edit records", "Manage automation", "Invite members", "Configure workspace"];
const roles = ["Admin", "Manager", "Executive", "Viewer"];
const demonstrationRoles = ["Owner", ...roles, "Super Admin"];
const coreModules = ["dashboard", "leads"];
const services = ["Meta Ads", "Google Ads", "Website forms", "WhatsApp", "External lead source"];
const planLimits: Record<string, { seats: number; records: number; label: string }> = {
  Starter: { seats: 5, records: 1000, label: "For a single sales team" },
  Growth: { seats: 25, records: 10000, label: "For teams running multiple pipelines" },
  Business: { seats: 100, records: 50000, label: "For multiple business units" }
};
const defaults: Config = {
  brandName: "", timezone: "Asia/Kolkata", locale: "en-IN", navAliases: {}, widgets,
  hiddenFields: [], fieldOrder: [], objects: [], digest: true, assignments: true, reminders: true,
  templates: [
    { id: "initial", name: "First follow-up", channel: "Email", body: "Hi {{first_name}}, thank you for reaching out. Would you be available for a short call this week?" },
    { id: "reminder", name: "Appointment confirmation", channel: "WhatsApp", body: "Hi {{first_name}}, this confirms your appointment on {{appointment_date}}. Please reply here if you need to reschedule." }
  ],
  directory: [
    { id: "priya", name: "Priya Shah", email: "priya@example.test", role: "Admin", team: "Sales", status: "Active" },
    { id: "arjun", name: "Arjun Rao", email: "arjun@example.test", role: "Manager", team: "Sales", status: "Active" }
  ],
  teams: [{ id: "sales", name: "Sales", department: "Revenue" }, { id: "support", name: "Customer Success", department: "Operations" }],
  permissions: { Admin: rights, Manager: rights.slice(0, 3), Executive: rights.slice(0, 2), Viewer: rights.slice(0, 1) },
  integrations: {}, plan: "Growth", audit: []
};
const platformDefaults: Platform = {
  orgs: {}, features: ["AI Copilot", "Automation", "Research"], maintenance: false,
  supportEmail: "support@example.test", requests: [],
  activity: []
};
const settingTabs = [
  { label: "Appearance", icon: Palette }, { label: "Workspace", icon: Building2 }, { label: "Industry", icon: ListTree }, { label: "Data model", icon: Database },
  { label: "Pipelines", icon: Columns3 }, { label: "Navigation", icon: Settings2 }, { label: "Dashboards", icon: LayoutDashboard },
  { label: "Communications", icon: Mail }, { label: "Notifications", icon: Bell }
];
/** Signed in: only the sections that are saved on the server (appearance is per device, and says so). */
const liveSettingTabs = [...settingTabs.filter(tab => tab.label !== "Industry"), { label: "Password", icon: ShieldCheck }];
const adminTabs = [
  { label: "Members", icon: Users }, { label: "Teams", icon: Building2 }, { label: "Permissions", icon: ShieldCheck },
  { label: "Integrations", icon: Plug2 }, { label: "Subscription", icon: Wallet }, { label: "Audit log", icon: History }
];
const liveAdminTabs = adminTabs.filter(tab => !["Integrations", "Subscription"].includes(tab.label));
const platformTabs = [
  { label: "Organisations", icon: Building2 }, { label: "Plans", icon: Wallet }, { label: "Entitlements", icon: ShieldCheck },
  { label: "Templates", icon: FileText }, { label: "Support", icon: Mail }, { label: "System activity", icon: History }, { label: "Preferences", icon: Settings2 }
];

function submitData(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return new FormData(event.currentTarget);
}

function valueOf(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

function toggleItem(values: string[], name: string, on: boolean) {
  return on ? Array.from(new Set([...values, name])) : values.filter(value => value !== name);
}

function reorder(values: string[], current: number, offset: number) {
  const next = [...values];
  [next[current], next[current + offset]] = [next[current + offset], next[current]];
  return next;
}

function moduleLabel(module: string) {
  return module.replace(/([a-z])([A-Z])/g, "$1 $2").split(/[-_ ]+/).map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
}

function readPlatform(): Platform {
  try {
    return { ...platformDefaults, ...JSON.parse(localStorage.getItem("cal-ria-m-platform") ?? "{}") };
  } catch {
    return platformDefaults;
  }
}

export function Settings({ page }: { page: string }) {
  const workspaceId = useCRM(state => state.workspaceId);
  return <SettingsContent key={`${page}:${workspaceId}`} page={page} />;
}

/** Which parts of a settings change belong to the server. */
function serverParts(changes: Partial<Config>): SyncPart[] {
  const parts: SyncPart[] = [];
  if (changes.navAliases) parts.push("navigation");
  if (changes.widgets) parts.push("dashboard");
  if (changes.fieldOrder || changes.hiddenFields) parts.push("data_model");
  if (changes.templates) parts.push("templates");
  if (changes.brandName !== undefined || changes.timezone || changes.locale) parts.push("unit");
  return parts;
}

const LiveMoneyRules = dynamic(() => import("./real-estate/deals-live").then(m => m.LiveMoneyRules));

function SettingsContent({ page }: { page: string }) {
  const { workspaceId, workspaces, db, patch, notify, changeIndustry, role, setRole, theme, toggleTheme } = useCRM();
  const live = useLive();
  const client = useQueryClient();
  const workspace = workspaces.find(item => item.id === workspaceId);
  const data = db[workspaceId];
  const tabs = page === "platform" ? platformTabs : page === "admin" ? (live ? liveAdminTabs : adminTabs) : live ? (workspace?.industry === "real" ? [...liveSettingTabs, { label: "Booking rules", icon: Wallet }] : liveSettingTabs) : settingTabs;
  const [active, setActive] = useState(tabs[0].label);
  const [editField, setEditField] = useState("");
  const [editTemplate, setEditTemplate] = useState("");
  const [integration, setIntegration] = useState("");
  const [editingStage, setEditingStage] = useState<string | null>(null);
  const [industrySelection, setIndustrySelection] = useState(workspace?.industry ?? Object.keys(templates)[0]);
  const [platform, setPlatform] = useState(readPlatform);
  if (!workspace || !data) return null;

  const orgWorkspaces = workspaces.filter(item => item.org === workspace.org);
  const settingsId = page === "admin" ? orgWorkspaces[0].id : workspaceId;
  const config = { ...defaults, ...(db[settingsId].extra.settings as Partial<Config> | undefined) };
  const order = [...config.fieldOrder, ...data.fields.map(field => field.id)];
  const fields = [...data.fields].sort((first, second) => order.indexOf(first.id) - order.indexOf(second.id));
  const field = fields.find(item => item.id === editField);
  const moveField = (index: number, offset: number) => {
    const fieldOrder = reorder(fields.map(item => item.id), index, offset);
    patch(current => ({ ...current, fields: [...current.fields].sort((first, second) => fieldOrder.indexOf(first.id) - fieldOrder.indexOf(second.id)) }));
    save({ fieldOrder }, offset < 0 ? "Field moved up" : "Field moved down");
  };
  const message = config.templates.find(item => item.id === editTemplate);
  const allModules = Array.from(new Set([...Object.values(templates).flatMap(template => template.modules), ...data.modules]));
  const save = (changes: Partial<Config>, action: string, sync: SyncPart[] = serverParts(changes)) => {
    useCRM.setState(state => {
      const current = state.db[settingsId];
      const previous = { ...defaults, ...(current.extra.settings as Partial<Config> | undefined) };
      const settings = { ...previous, ...changes, audit: [{ id: uid(), action, date: new Date().toISOString() }, ...previous.audit].slice(0, 100) };
      return { db: { ...state.db, [settingsId]: { ...current, extra: { ...current.extra, settings } } } };
    });
    notify(action);
    // A signed-in workspace keeps these on the server so they follow the business unit, not this browser.
    if (live && sync.length) void pushUnitSettings(live, sync, client).catch(error => notify(error instanceof ApiError ? error.display : "Could not save this to the server. Try again."));
  };
  const updatePlatform = (changes: Partial<Platform>, title: string) => {
    const next = { ...platform, ...changes, activity: [{ id: uid(), title, date: new Date().toISOString() }, ...platform.activity].slice(0, 100) };
    setPlatform(next);
    localStorage.setItem("cal-ria-m-platform", JSON.stringify(next));
    notify(title);
  };
  const date = (input: string) => new Date(input).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

  let content: ReactNode;
  switch (active) {
    case "Booking rules":
      content = <LiveMoneyRules role={role} />;
      break;
    case "Appearance":
      content = <AppearancePanel />;
      break;
    case "Password":
      content = <><EmailVerification /><ChangePassword /></>;
      break;
    case "Workspace":
      content = live ? <LiveWorkspace /> : <>
        <Section title="Branding and regional format" description={workspace.org}>
          <form className="settings-form" onSubmit={event => {
            const form = submitData(event);
            save({ brandName: valueOf(form, "brand"), timezone: valueOf(form, "timezone"), locale: valueOf(form, "locale") }, "Workspace preferences saved");
          }}>
            <div className="settings-fields">
              <label>Display name<input name="brand" defaultValue={config.brandName || workspace.name} required /></label>
              <label>Time zone<select aria-label="Time zone" name="timezone" defaultValue={config.timezone}><option value="Asia/Kolkata">India Standard Time</option><option value="Asia/Dubai">Gulf Standard Time</option><option value="Asia/Singapore">Singapore Standard Time</option></select></label>
              <label>Locale<select aria-label="Locale" name="locale" defaultValue={config.locale}><option value="en-IN">English (India)</option><option value="hi-IN">Hindi (India)</option><option value="te-IN">Telugu (India)</option></select></label>
            </div>
            <div><Btn submit primary>Save preferences</Btn></div>
          </form>
        </Section>
        <Section title="Appearance">
          <div className="settings-line"><span>Colour theme</span><Btn onClick={toggleTheme}>Switch to {theme === "light" ? "dark" : "light"} mode</Btn></div>
        </Section>
      </>;
      break;
    case "Industry": {
      const template = templates[industrySelection];
      content = <Section title="Industry template" description={`Current template · ${templates[workspace.industry]?.name ?? workspace.industry}`}>
        <div className="settings-form">
          <label>Preview industry<select aria-label="Preview industry" value={industrySelection} onChange={event => setIndustrySelection(event.target.value)}>{Object.entries(templates).map(([id, item]) => <option key={id} value={id}>{item.name}</option>)}</select></label>
          <Table headers={["Configuration", "Preview"]}>
            <tr><td>Record terminology</td><td>{[template.lead, template.deal, template.catalog, template.booking, template.appointment].join(", ")}</td></tr>
            <tr><td>Pipeline</td><td>{template.stages.join(" → ")}</td></tr>
            <tr><td>Form fields</td><td>{template.fields.map(item => item.label).join(", ") || "Standard fields"}</td></tr>
            <tr><td>Modules</td><td>{template.modules.map(moduleLabel).join(", ")}</td></tr>
          </Table>
          <div><Btn primary disabled={industrySelection === workspace.industry} onClick={() => {
            if (!window.confirm(`Apply the ${template.name} template to ${workspace.name}?`)) return;
            changeIndustry(industrySelection);
            save({}, `${template.name} template applied`);
          }}>Apply template</Btn></div>
        </div>
      </Section>;
      break;
    }
    case "Data model":
      content = <>
        <Section title="Custom fields" description={`Define what your team records for each ${templates[workspace.industry]?.lead.toLowerCase() ?? "lead"}.`}>
          <div className="settings-stack">
            <Table headers={["Field", "Type", "Rules", "Actions"]}>
              {fields.map(item => <tr key={item.id}>
                <td>{item.label}</td><td>{moduleLabel(item.type)}</td>
                <td>{item.required ? "Required" : "Optional"}{config.hiddenFields.includes(item.id) && " · Hidden"}</td>
                <td><div className="settings-inline">
                  <button type="button" className="settings-text-btn" onClick={() => setEditField(item.id)}>Edit</button>
                  <button type="button" className="settings-text-btn" onClick={() => {
                    if (!window.confirm(`Remove ${item.label} from the form?`)) return;
                    patch(current => ({ ...current, fields: current.fields.filter(candidate => candidate.id !== item.id) }));
                    setEditField("");
                    save({ fieldOrder: config.fieldOrder.filter(id => id !== item.id), hiddenFields: config.hiddenFields.filter(id => id !== item.id) }, `${item.label} field removed`);
                  }}>Remove</button>
                </div></td>
              </tr>)}
              {!fields.length && <tr><td colSpan={4}>Add a custom field to collect information specific to your business.</td></tr>}
            </Table>
            <form className="settings-form" key={editField || "new"} onSubmit={event => {
              const form = submitData(event);
              const label = valueOf(form, "label");
              if (!label) return notify("Enter a field label");
              if (fields.some(item => item.id !== field?.id && item.label.toLowerCase() === label.toLowerCase())) return notify("This field label is already in use");
              const options = valueOf(form, "options").split(",").map(option => option.trim()).filter(Boolean);
              const type = valueOf(form, "type") as typeof data.fields[number]["type"];
              if (type === "select" && !options.length) return notify("Enter at least one option for a select field");
              const next = { id: field?.id ?? uid(), label, type, required: form.has("required"), ...(type === "select" ? { options } : {}) };
              patch(current => ({ ...current, fields: field ? current.fields.map(item => item.id === field.id ? next : item) : [...current.fields, next] }));
              save(next.required ? { hiddenFields: config.hiddenFields.filter(id => id !== next.id) } : {}, `${label} field saved`, ["data_model"]);
              setEditField("");
              event.currentTarget.reset();
            }}>
              <div className="settings-fields">
                <label>Field label<input name="label" defaultValue={field?.label} required /></label>
                <label>Field type<select aria-label="Field type" name="type" defaultValue={field?.type ?? "text"}><option value="text">Text</option><option value="number">Number</option><option value="date">Date</option><option value="select">Select</option></select></label>
                <label>Options for select fields<input name="options" defaultValue={field?.options?.join(", ")} placeholder="Separate options with commas" /></label>
                <label className="settings-check"><input type="checkbox" name="required" defaultChecked={field?.required} />Required</label>
              </div>
              <div className="settings-inline"><Btn submit primary>{field ? "Save field" : "Add field"}</Btn>{field && <Btn onClick={() => setEditField("")}>Cancel</Btn>}</div>
            </form>
          </div>
        </Section>
        <Section title="Form layout preview" description="Arrange how your team sees custom fields.">
          <div className="settings-list">{fields.map((item, index) => <div className="settings-line settings-form" key={item.id} style={{ display: "flex" }}>
            <CheckField checked={item.required || !config.hiddenFields.includes(item.id)} disabled={item.required} onChange={enabled => save({ hiddenFields: toggleItem(config.hiddenFields, item.id, !enabled) }, "Field visibility updated")}>{item.label}{item.required ? " *" : ""}</CheckField>
            <div className="settings-inline">
              <Btn disabled={index === 0} onClick={() => moveField(index, -1)}><ArrowUp size={14} aria-label={`Move ${item.label} up`} /></Btn>
              <Btn disabled={index === fields.length - 1} onClick={() => moveField(index, 1)}><ArrowDown size={14} aria-label={`Move ${item.label} down`} /></Btn>
            </div>
          </div>)}
          {!fields.length && <span className="settings-muted">Custom fields will appear here.</span>}</div>
          {fields.some(item => item.required || !config.hiddenFields.includes(item.id)) && <div className="settings-form settings-preview">
            <div className="settings-fields">{fields.filter(item => item.required || !config.hiddenFields.includes(item.id)).map(item => <label key={item.id}>{item.label}{item.required ? " *" : ""}{item.type === "select"
              ? <select disabled defaultValue=""><option value="">Select an option</option>{item.options?.map(option => <option key={option}>{option}</option>)}</select>
              : <input type={item.type} disabled />}</label>)}</div>
          </div>}
        </Section>
        <Section title="Custom objects" description="Draft a custom object and its relationship to an existing record type.">
          <div className="settings-stack">
            {config.objects.length > 0 && <Table headers={["Object", "Relationship", "Action"]}>{config.objects.map(item => <tr key={item.id}><td>{item.name}</td><td>{item.relatedTo}</td><td><button type="button" className="settings-text-btn" onClick={() => {
              if (window.confirm(`Remove the ${item.name} object definition?`)) save({ objects: config.objects.filter(candidate => candidate.id !== item.id) }, "Custom object removed");
            }}>Remove</button></td></tr>)}</Table>}
            <form className="settings-form" onSubmit={event => {
              const form = submitData(event);
              const name = valueOf(form, "name");
              if (!name) return notify("Enter an object name");
              if (config.objects.some(item => item.name.toLowerCase() === name.toLowerCase())) return notify("This object already exists");
              save({ objects: [...config.objects, { id: uid(), name, relatedTo: valueOf(form, "relationship") }] }, "Custom object added");
              event.currentTarget.reset();
            }}>
              <div className="settings-fields"><label>Object name<input name="name" required placeholder="Service contracts" /></label><label>Related record<select aria-label="Related record" name="relationship"><option>Lead</option><option>Contact</option><option>Company</option><option>Deal</option></select></label></div>
              <div><Btn submit>Add object</Btn></div>
            </form>
          </div>
        </Section>
      </>;
      break;
    case "Pipelines":
      content = live ? <LivePipelines /> : <Section title={`${templates[workspace.industry]?.deal ?? "Deal"} pipeline stages`} description="Changes apply to the active workspace pipeline.">
        <div className="settings-stack">
          <div className="settings-list">{data.stages.map((stage, index) => <div className="settings-line" key={stage}>
            <div className="settings-inline"><span className="settings-status">{index + 1}</span><strong>{stage}</strong></div>
            <div className="settings-inline">
              <Btn disabled={index === 0} onClick={() => { patch(current => ({ ...current, stages: reorder(current.stages, index, -1) })); save({}, "Pipeline stage moved up"); }}><ArrowUp size={14} aria-label={`Move ${stage} up`} /></Btn>
              <Btn disabled={index === data.stages.length - 1} onClick={() => { patch(current => ({ ...current, stages: reorder(current.stages, index, 1) })); save({}, "Pipeline stage moved down"); }}><ArrowDown size={14} aria-label={`Move ${stage} down`} /></Btn>
              <Btn onClick={() => setEditingStage(stage)}>Rename</Btn>
              <Btn disabled={data.stages.length < 2} onClick={() => {
                const fallback = data.stages.find(item => item !== stage)!;
                if (!window.confirm(`Remove ${stage} and move its records to ${fallback}?`)) return;
                patch(current => ({ ...current, stages: current.stages.filter(item => item !== stage), leads: current.leads.map(item => item.stage === stage ? { ...item, stage: fallback } : item) }));
                setEditingStage(null);
                save({}, "Pipeline stage removed");
              }}>Remove</Btn>
            </div>
          </div>)}</div>
          <form className="settings-form" key={editingStage ?? "new"} onSubmit={event => {
            const form = submitData(event);
            const name = valueOf(form, "stage");
            if (!name) return notify("Enter a stage name");
            if (data.stages.some(stage => stage !== editingStage && stage.toLowerCase() === name.toLowerCase())) return notify("A stage with that name already exists");
            patch(current => ({
              ...current,
              stages: editingStage === null ? [...current.stages, name] : current.stages.map(stage => stage === editingStage ? name : stage),
              leads: editingStage === null ? current.leads : current.leads.map(item => ({ ...item, stage: item.stage === editingStage ? name : item.stage, reached: item.reached?.map(stage => stage === editingStage ? name : stage) }))
            }));
            save({}, `${name} stage saved`);
            setEditingStage(null);
            event.currentTarget.reset();
          }}>
            <label>Stage name<input name="stage" defaultValue={editingStage ?? ""} required /></label>
            <div className="settings-inline"><Btn primary submit>{editingStage === null ? "Add stage" : "Save stage"}</Btn>{editingStage !== null && <Btn onClick={() => setEditingStage(null)}>Cancel</Btn>}</div>
          </form>
        </div>
      </Section>;
      break;
    case "Navigation":
      content = <Section title="Modules and navigation" description="Enable the sections your team needs. Module names can be customised for this workspace.">
        <form className="settings-form" onSubmit={event => {
          const form = submitData(event);
          const modules = allModules.filter(name => coreModules.includes(name) || form.has(`module:${name}`));
          const navAliases = Object.fromEntries(allModules.flatMap(name => {
            const alias = valueOf(form, `alias:${name}`);
            return alias ? [[name, alias]] : [];
          }));
          patch(current => ({ ...current, modules }));
          save({ navAliases }, "Navigation configuration saved");
        }}>
          <div className="settings-list">{allModules.map(name => <div className="settings-line" key={name}>
            <label className="settings-check"><input type="checkbox" name={`module:${name}`} defaultChecked={data.modules.includes(name) || coreModules.includes(name)} disabled={coreModules.includes(name)} />{moduleLabel(name)}</label>
            <div><input name={`alias:${name}`} aria-label={`Navigation name for ${moduleLabel(name)}`} defaultValue={config.navAliases[name]} placeholder="Use default name" /></div>
          </div>)}</div>
          <div><Btn primary submit>Save navigation</Btn></div>
        </form>
      </Section>;
      break;
    case "Dashboards":
      content = <Section title="Dashboard widgets" description="Select the metrics and operational summaries shown in this workspace.">
        <form className="settings-form" onSubmit={event => {
          const form = submitData(event);
          save({ widgets: widgets.filter(item => form.has(item)) }, "Dashboard configuration saved");
        }}>
          <div className="settings-fields">{widgets.map(item => <label className="settings-check" key={item}><input type="checkbox" name={item} defaultChecked={config.widgets.includes(item)} />{item}</label>)}</div>
          <div><Btn primary submit>Save widgets</Btn></div>
        </form>
      </Section>;
      break;
    case "Communications":
      content = <Section title="Communication templates" description="Reusable drafts for follow-ups and appointment reminders.">
        <div className="settings-stack">
          <Table headers={["Name", "Channel", "Action"]}>{config.templates.map(item => <tr key={item.id}><td>{item.name}</td><td>{item.channel}</td><td><button type="button" className="settings-text-btn" onClick={() => setEditTemplate(item.id)}>Edit</button></td></tr>)}</Table>
          <form className="settings-form" key={message?.id ?? "new"} onSubmit={event => {
            const form = submitData(event);
            const next = { id: message?.id ?? uid(), name: valueOf(form, "name"), channel: valueOf(form, "channel"), body: valueOf(form, "body") };
            if (!next.name || !next.body) return notify("Enter a template name and message");
            save({ templates: message ? config.templates.map(item => item.id === message.id ? next : item) : [...config.templates, next] }, "Communication template saved");
            setEditTemplate("");
            event.currentTarget.reset();
          }}>
            <div className="settings-fields"><label>Template name<input name="name" defaultValue={message?.name} required /></label><label>Channel<select aria-label="Channel" name="channel" defaultValue={message?.channel}><option>Email</option><option>WhatsApp</option><option>SMS</option><option>Website chat</option></select></label></div>
            <label>Message<textarea name="body" defaultValue={message?.body} required /></label>
            <div className="settings-inline"><Btn primary submit>{message ? "Save template" : "Add template"}</Btn>{message && <><Btn onClick={() => setEditTemplate("")}>Cancel</Btn><Btn onClick={() => { if (!window.confirm(`Delete ${message.name}?`)) return; save({ templates: config.templates.filter(item => item.id !== message.id) }, "Communication template removed"); setEditTemplate(""); }}>Delete</Btn></>}</div>
          </form>
        </div>
      </Section>;
      break;
    case "Notifications":
      content = live ? <LiveNotificationPreferences /> : <Section title="Notification preferences" description="Saved preferences for this prototype workspace.">
        <div className="settings-form">
          <CheckField checked={config.assignments} onChange={on => save({ assignments: on }, "Assignment preference saved")}>New record assignments</CheckField>
          <CheckField checked={config.reminders} onChange={on => save({ reminders: on }, "Reminder preference saved")}>Follow-up reminders</CheckField>
          <CheckField checked={config.digest} onChange={on => save({ digest: on }, "Digest preference saved")}>Weekly business digest</CheckField>
        </div>
      </Section>;
      break;
    case "Members":
      content = live ? <LiveMembers /> : <>
        <Section title="Team directory" description={`${config.directory.length} members and invitations in ${workspace.org}`}>
          <Table headers={["Member", "Team", "Role", "Status"]}>{config.directory.map(person => <tr key={person.id}>
            <td><strong>{person.name || person.email}</strong><div className="settings-muted">{person.email}</div></td><td>{person.team}</td>
            <td><select className="settings-control" aria-label={`Role for ${person.email}`} value={person.role} onChange={event => save({ directory: config.directory.map(item => item.id === person.id ? { ...item, role: event.target.value } : item) }, "Member role updated")}>{roles.map(item => <option key={item}>{item}</option>)}</select></td>
            <td><span className="settings-status">{person.status}</span>{person.status === "Invited" && <button type="button" className="settings-text-btn" onClick={() => { if (window.confirm(`Revoke the invitation for ${person.email}?`)) save({ directory: config.directory.filter(item => item.id !== person.id) }, "Invitation revoked"); }}>Revoke</button>}</td>
          </tr>)}</Table>
        </Section>
        <Section title="Invite a member" description="Invitations are stored locally for demonstration.">
          <form className="settings-form" onSubmit={event => {
            const form = submitData(event);
            const email = valueOf(form, "email").toLowerCase();
            if (config.directory.some(person => person.email.toLowerCase() === email)) return notify("This address is already in the directory");
            save({ directory: [...config.directory, { id: uid(), name: valueOf(form, "name"), email, role: valueOf(form, "role"), team: valueOf(form, "team"), status: "Invited" }] }, "Simulated invitation created");
            event.currentTarget.reset();
          }}>
            <div className="settings-fields"><label>Name<input name="name" /></label><label>Work email<input name="email" type="email" required /></label>
              <label>Role<select aria-label="Invite role" name="role" defaultValue="Executive">{roles.map(item => <option key={item}>{item}</option>)}</select></label>
              <label>Team<select aria-label="Invite team" name="team"><option>Unassigned</option>{config.teams.map(item => <option key={item.id}>{item.name}</option>)}</select></label></div>
            <div><Btn primary submit>Simulate invitation</Btn></div>
          </form>
        </Section>
      </>;
      break;
    case "Teams":
      content = live ? <LiveTeams /> : <Section title="Teams and departments" description="Group members by responsibility.">
        <div className="settings-stack">
          <Table headers={["Team", "Department", "Members"]}>{config.teams.map(team => <tr key={team.id}><td>{team.name}</td><td>{team.department}</td><td>{config.directory.filter(item => item.team === team.name).length}</td></tr>)}</Table>
          <form className="settings-form" onSubmit={event => {
            const form = submitData(event);
            const name = valueOf(form, "name");
            const department = valueOf(form, "department");
            if (!name || !department) return notify("Enter a team and department name");
            if (config.teams.some(team => team.name.toLowerCase() === name.toLowerCase())) return notify("This team already exists");
            save({ teams: [...config.teams, { id: uid(), name, department }] }, "Team created");
            event.currentTarget.reset();
          }}><div className="settings-fields"><label>Team name<input name="name" required /></label><label>Department<input name="department" required /></label></div><div><Btn submit primary>Create team</Btn></div></form>
        </div>
      </Section>;
      break;
    case "Permissions":
      content = live ? <LivePermissions /> : <>
        <Section title="Demo role" description="Role switching affects the frontend demonstration. Production authorisation requires server-side checks.">
          <label className="settings-label">View the CRM as<select aria-label="View workspace as" className="settings-control" value={role} onChange={event => setRole(event.target.value)}>
            {Array.from(new Set([...demonstrationRoles, role])).map(item => <option key={item}>{item}</option>)}
          </select></label>
        </Section>
        <Section title="Permission matrix" description="Review and edit workspace policy drafts.">
          <Table headers={["Permission", ...roles]}>{rights.map(right => <tr key={right}><td>{right}</td>{roles.map(item => <td key={item}><input className="settings-control" type="checkbox" aria-label={`${item}: ${right}`} checked={(config.permissions[item] ?? []).includes(right)} onChange={event => {
            save({ permissions: { ...config.permissions, [item]: toggleItem(config.permissions[item] ?? [], right, event.target.checked) } }, "Permission draft updated");
          }} /></td>)}</tr>)}</Table>
        </Section>
      </>;
      break;
    case "Integrations":
      content = <>
        <Section title="Integration settings" description="Connector settings are local drafts. Every connector is disconnected.">
          <div className="settings-list">{services.map(item => <div className="settings-line" key={item}><div><strong>{item}</strong><p className="settings-muted">{config.integrations[item] ? "Configuration saved locally" : "No configuration"}</p></div><div className="settings-inline"><span className="settings-status">Not connected</span><Btn onClick={() => setIntegration(item)}>Configure</Btn></div></div>)}</div>
        </Section>
        {integration && <Section title={`Configure ${integration}`} description="Use a sample account or form label.">
          <form className="settings-form" key={integration} onSubmit={event => {
            const form = submitData(event);
            const account = valueOf(form, "label");
            if (!account) return notify("Enter a configuration label");
            save({ integrations: { ...config.integrations, [integration]: account } }, "Integration draft saved");
            setIntegration("");
          }}>
            <label>Account or form label<input name="label" defaultValue={config.integrations[integration]} required /></label>
            <div className="settings-inline"><Btn submit primary>Save draft</Btn><Btn onClick={() => setIntegration("")}>Cancel</Btn></div>
          </form>
        </Section>}
      </>;
      break;
    case "Subscription": {
      const plan = platform.orgs[workspace.org]?.plan ?? config.plan;
      const limits = planLimits[plan] ?? planLimits.Growth;
      const orgLeads = orgWorkspaces.reduce((total, item) => total + (db[item.id]?.leads.length ?? 0), 0);
      content = <Section title="Subscription and usage" description="Plan changes are local simulations.">
        <div className="settings-stack">
          <Table headers={["Resource", "Current usage", "Plan limit"]}><tr><td>Member seats</td><td>{config.directory.length}</td><td>{limits.seats}</td></tr><tr><td>Lead records</td><td>{orgLeads}</td><td>{limits.records.toLocaleString("en-IN")}</td></tr></Table>
          <label className="settings-label">Plan<select aria-label="Plan" className="settings-control" value={plan} onChange={event => {
            const plan = event.target.value;
            save({ plan }, "Demo subscription updated");
            const tenant = platform.orgs[workspace.org] ?? { status: "Active", plan };
            const next = { ...platform, orgs: { ...platform.orgs, [workspace.org]: { ...tenant, plan } } };
            setPlatform(next);
            localStorage.setItem("cal-ria-m-platform", JSON.stringify(next));
          }}>{Object.keys(planLimits).map(item => <option key={item}>{item}</option>)}</select></label>
        </div>
      </Section>;
      break;
    }
    case "Audit log": {
      if (live) { content = <LiveAuditLog />; break; }
      const orgAudit = orgWorkspaces.flatMap(item => {
        const entries = (db[item.id]?.extra.settings as Partial<Config> | undefined)?.audit ?? [];
        return entries.map(entry => ({ ...entry, workspace: item.name }));
      }).sort((first, second) => second.date.localeCompare(first.date));
      content = <Section title="Configuration audit log" description="Records changes made from workspace settings and administration.">
        <Table headers={["Action", "Workspace", "Time (IST)"]}>{orgAudit.map(item => <tr key={item.id}><td>{item.action}</td><td>{item.workspace}</td><td>{date(item.date)}</td></tr>)}{!orgAudit.length && <tr><td colSpan={3}>No configuration changes have been recorded.</td></tr>}</Table>
      </Section>;
      break;
    }
    case "Organisations": {
      const orgs = Array.from(new Set(workspaces.map(item => item.org)));
      content = <Section title="Tenant directory" description={`${orgs.length} organisations across ${workspaces.length} workspaces · simulated platform controls`}>
        <Table headers={["Organisation", "Workspaces", "Lead records", "Plan", "Tenant status"]}>{orgs.map(org => {
          const owned = workspaces.filter(item => item.org === org);
          const tenant = platform.orgs[org] ?? { status: "Active", plan: "Growth" };
          return <tr key={org}><td><strong>{org}</strong></td><td>{owned.length}</td><td>{owned.reduce((count, item) => count + (db[item.id]?.leads.length ?? 0), 0)}</td>
            <td><select className="settings-control" aria-label={`Plan for ${org}`} value={tenant.plan} onChange={event => updatePlatform({ orgs: { ...platform.orgs, [org]: { ...tenant, plan: event.target.value } } }, `${org} plan updated`)}>{Object.keys(planLimits).map(item => <option key={item}>{item}</option>)}</select></td>
            <td><select className="settings-control" aria-label={`Status for ${org}`} value={tenant.status} onChange={event => updatePlatform({ orgs: { ...platform.orgs, [org]: { ...tenant, status: event.target.value } } }, `${org} tenant status updated`)}><option>Active</option><option>Trial</option><option>Suspended</option></select></td></tr>;
        })}</Table>
      </Section>;
      break;
    }
    case "Plans":
      content = <Section title="Subscription plans" description="Plan definitions for the platform demonstration."><Table headers={["Plan", "Description", "Seats", "Lead records"]}>
        {Object.entries(planLimits).map(([name, limits]) => <tr key={name}><td><strong>{name}</strong></td><td>{limits.label}</td><td>{limits.seats}</td><td>{limits.records.toLocaleString("en-IN")}</td></tr>)}
      </Table></Section>;
      break;
    case "Entitlements":
      content = <Section title="Feature entitlements" description="Edit demo availability policy."><div className="settings-form">
        {["AI Copilot", "Automation", "Research", "Voice Studio", "Lead Intelligence", "Advanced analytics"].map(item => <CheckField key={item} checked={platform.features.includes(item)} onChange={on => updatePlatform({ features: toggleItem(platform.features, item, on) }, `${item} entitlement updated`)}>{item}</CheckField>)}
      </div></Section>;
      break;
    case "Templates":
      content = <Section title="Industry registry" description="Shared industry definitions available for workspace setup."><Table headers={["Template", "Core record", "Pipeline stages", "Custom fields"]}>
        {Object.entries(templates).map(([id, item]) => <tr key={id}><td><strong>{item.name}</strong></td><td>{item.lead}</td><td>{item.stages.join(" → ")}</td><td>{item.fields.length}</td></tr>)}
      </Table></Section>;
      break;
    case "Support":
      content = <Section title="Support requests" description="Log and resolve tenant requests in this demonstration."><div className="settings-stack">
        <Table headers={["Request", "Organisation", "Status"]}>
          {platform.requests.map(item => <tr key={item.id}><td>{item.title}</td><td>{item.org}</td><td><select className="settings-control" aria-label={`Status for ${item.title}`} value={item.status} onChange={event => updatePlatform({ requests: platform.requests.map(request => request.id === item.id ? { ...request, status: event.target.value } : request) }, "Support request updated")}><option>Open</option><option>Investigating</option><option>Resolved</option></select></td></tr>)}
          {!platform.requests.length && <tr><td colSpan={3}>No support requests.</td></tr>}
        </Table>
        <form className="settings-form" onSubmit={event => {
          const form = submitData(event);
          const title = valueOf(form, "title");
          if (!title) return notify("Enter a request title");
          updatePlatform({ requests: [...platform.requests, { id: uid(), title, org: valueOf(form, "org"), status: "Open" }] }, "Support request created");
          event.currentTarget.reset();
        }}><div className="settings-fields"><label>Request<input name="title" required /></label><label>Organisation<select aria-label="Organisation" name="org">{Array.from(new Set(workspaces.map(item => item.org))).map(item => <option key={item}>{item}</option>)}</select></label></div><div><Btn primary submit>Log request</Btn></div></form>
      </div></Section>;
      break;
    case "System activity":
      content = <Section title="Platform activity"><Table headers={["Event", "Time (IST)"]}>{platform.activity.map(item => <tr key={item.id}><td>{item.title}</td><td>{date(item.date)}</td></tr>)}{!platform.activity.length && <tr><td colSpan={2}>No platform changes have been recorded.</td></tr>}</Table></Section>;
      break;
    case "Preferences":
      content = <Section title="Platform settings" description="These settings are demonstration controls.">
        <form className="settings-form" onSubmit={event => { const form = submitData(event); updatePlatform({ supportEmail: valueOf(form, "email"), maintenance: form.has("maintenance") }, "Platform settings saved"); }}>
          <label>Support email<input name="email" type="email" defaultValue={platform.supportEmail} required /></label>
          <label className="settings-check"><input type="checkbox" name="maintenance" defaultChecked={platform.maintenance} />Maintenance mode flag</label>
          <div><Btn primary submit>Save platform settings</Btn></div>
        </form>
      </Section>;
      break;
  }

  return <>
    <div className="page-heading"><div><h1>{page === "platform" ? "Platform administration" : page === "admin" ? "Administration" : "Business settings"}</h1></div></div>
    <div className="settings-layout">
    <nav className="settings-nav" aria-label={page === "platform" ? "Platform administration" : "Settings sections"}>
      {tabs.map(({ label, icon: Icon }) => <button key={label} type="button" aria-current={active === label ? "page" : undefined} onClick={() => setActive(label)}><Icon size={15} />{label}</button>)}
    </nav>
    <div className="settings-content">{content}</div>
    </div>
  </>;
}

type AuthMode = "signin" | "signup" | "forgot" | "reset" | "workspace" | "configuration" | "review" | "complete";
type Review = { stages: string; fieldLabels: string; agents: string; followUp: string; reply: string; dashboards: string[] };

const authCopy: Record<AuthMode, { title: string; description: string }> = {
  signin: { title: "Sign in to Cal-Ria-M", description: "Open your CRM workspace." },
  signup: { title: "Create your account", description: "Set up a workspace for your business." },
  forgot: { title: "Reset your password", description: "We email you a link to set a new password." },
  reset: { title: "Set a new password", description: "Choose a demonstration password to complete the recovery preview." },
  workspace: { title: "Set up your workspace", description: "Choose an industry and invite the people who will use your CRM." },
  configuration: { title: "Configure your CRM", description: "Start with an industry template or draft a configuration from your business description." },
  review: { title: "Review your configuration", description: "Edit the simulated recommendations before creating the workspace." },
  complete: { title: "Your workspace is ready", description: "Start with your selected configuration and adapt it as your team grows." }
};

/** The same steps when they are real: nothing is a preview. */
const liveCopy: Partial<Record<AuthMode, string>> = {
  forgot: "Enter the email address you sign in with.",
  workspace: "Name your business and choose what it does. You can change the name later."
};
const NO_SERVER = "The server can’t be reached right now. Try again in a minute.";

function guessIndustry(description: string, current: string) {
  const text = description.toLowerCase();
  const hints: [RegExp, RegExp][] = [
    [/real estate|propert(y|ies)|home buyers/, /real estate/],
    [/student|college|admission|course|school/, /education/],
    [/clinic|hospital|healthcare|dental/, /health/],
    [/dealership|vehicle|motor|car sales/, /auto/],
    [/interior|renovation|furniture/, /interior/],
    [/consulting|consultancy|software|technology|professional services/, /professional|software|technology/],
    [/travel|tourism|hotel/, /travel/],
    [/recruitment|staffing|hiring/, /recruit/],
    [/retail|shop|commerce/, /retail/]
  ];
  const match = hints.find(([keyword]) => keyword.test(text));
  if (!match) return current;
  return Object.entries(templates).find(([, template]) => match[1].test(template.name.toLowerCase()))?.[0] ?? current;
}

function proposal(industry: string): Review {
  const template = templates[industry];
  return {
    stages: template.stages.join(", "),
    fieldLabels: template.fields.map(item => item.label).join(", "),
    agents: `${template.lead} qualification, Follow-up assistant, Reporting assistant`,
    followUp: `Create a follow-up when a ${template.lead.toLowerCase()} remains in ${template.stages[0] ?? "the first stage"} for two business days.`,
    reply: `Hi {{first_name}}, thank you for reaching out. Would you like to discuss next steps this week?`,
    dashboards: widgets
  };
}

export function Auth({ onClose, initial = "signin" }: { onClose: () => void; initial?: "signin" | "workspace" }) {
  const { addWorkspace, notify, setRole } = useCRM();
  const initialIndustry = Object.keys(templates).find(id => /general/i.test(templates[id].name)) ?? Object.keys(templates)[0];
  const [mode, setMode] = useState<AuthMode>(initial);
  const [account, setAccount] = useState({ name: "", email: "" });
  const [workspace, setWorkspace] = useState({ org: "", name: "", industry: initialIndustry, businessType: "Private limited company", invite: "", brandName: "" });
  const [method, setMethod] = useState("template");
  const [segment,setSegment]=useState("");
  const [questions,setQuestions]=useState("");
  const [samples,setSamples]=useState<File[]>([]);
  const [completing,setCompleting]=useState(false);
  const [description, setDescription] = useState("");
  const [modules, setModules] = useState<string[]>([]);
  const [review, setReview] = useState<Review>(() => proposal(initialIndustry));
  const [status, setStatus] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  useEffect(() => { heading.current?.focus(); }, [mode]);
  const nav = (next: AuthMode, nextStatus = "") => { setMode(next); setStatus(nextStatus); };
  // Live auth (CRM-0197/0198): every step below that has an API calls it; the session then drives the shell.
  const client = useQueryClient();
  const session = useSession().data;
  const providers = useQuery({ queryKey: keys.providers, queryFn: () => api<Res<"authProviders">>("GET", "/v1/auth/providers"), retry: false });
  const catalog = useQuery({ queryKey: keys.catalog, queryFn: () => api<Res<"industryTemplates">>("GET", "/v1/catalog/industry-templates", { query: { limit: 100 } }), enabled: Boolean(session) && mode === "workspace", retry: false });
  const [busy, setBusy] = useState(false);
  // No reachable server (proxy error or network): the dialog runs as the offline demo and says so; nothing is saved.
  const offline = providers.error instanceof ApiError && (providers.error.status === 0 || providers.error.status >= 500);
  const live = async (request: () => Promise<unknown>, then: () => void) => {
    setBusy(true); setStatus("");
    try { await request(); await client.invalidateQueries(); then(); }
    catch (error) { setStatus(error instanceof ApiError ? error.display : "Something went wrong. Try again."); }
    finally { setBusy(false); }
  };
  const authError = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("auth_error");
  useEffect(() => {
    if (!authError) return;
    const reasons: Record<string, string> = { cancelled: "Google sign-in was cancelled.", expired: "That sign-in link expired. Try again.", email_unverified: "Your Google account's email is not verified.", conflict: "An account with this email already exists. Sign in with your password.", rate_limited: "Too many attempts. Try again in a few minutes." };
    setStatus(reasons[authError] ?? "Google sign-in failed. Try again.");
    window.history.replaceState(null, "", window.location.pathname + window.location.hash);
  }, [authError]);
  const allModules = Array.from(new Set(Object.values(templates).flatMap(template => template.modules)));

  const complete = async (nextReview: Review) => {
    const template = templates[workspace.industry];
    const stages = Array.from(new Set(nextReview.stages.split(",").map(item => item.trim()).filter(Boolean)));
    if (!stages.length) return setStatus("Enter at least one pipeline stage.");
    const fieldLabels = Array.from(new Set(nextReview.fieldLabels.split(",").map(item => item.trim()).filter(Boolean)));
    const fields = fieldLabels.map(label => template.fields.find(item => item.label === label) ?? { id: uid(), label, type: "text" as const, required: false });
    const invites = Array.from(new Set(workspace.invite.split(",").map(item => item.trim().toLowerCase()).filter(email => email && email !== account.email.toLowerCase())));
    if(samples.length&&(samples.length<5||samples.length>10||samples.some(file=>!file.size||file.size>15*1024*1024||! /\.(pdf|docx|xlsx|csv|jpe?g|png)$/i.test(file.name))))return setStatus("Provide 5–10 supported, non-empty samples of at most 15 MB each, or skip this step.");
    setCompleting(true);
    const previousId = useCRM.getState().workspaceId;
    addWorkspace(workspace.name, workspace.org, workspace.industry);
    const next = useCRM.getState();
    if (next.workspaceId === previousId) {setCompleting(false);return setStatus("Workspace creation did not complete. Try a different workspace name.");}
    next.patch(current => ({
      ...current, modules, stages, fields,
      leads: current.leads.map(lead => ({ ...lead, stage: stages.includes(lead.stage) ? lead.stage : stages[0] })),
      extra: {
        ...current.extra,
        settings: {
          ...defaults, brandName: workspace.brandName || workspace.name, businessType: workspace.businessType,
          widgets: nextReview.dashboards,
          templates: [{ id: uid(), name: "First follow-up", channel: "Email", body: nextReview.reply }, ...defaults.templates.slice(1)],
          directory: [
            { id: uid(), name: account.name, email: account.email, role: "Admin", team: "Sales", status: "Active" },
            ...invites.map(email => ({ id: uid(), name: "", email, role: "Executive", team: "Unassigned", status: "Invited" }))
          ],
          audit: [{ id: uid(), action: "Workspace configured during onboarding", date: new Date().toISOString() }]
        },
        onboarding: { method, agents: nextReview.agents, followUp: nextReview.followUp }
      }
    }));
    setRole("Admin");
    const scope={workspaceId:next.workspaceId,organisationId:workspace.org};
    const pack=getPack(workspace.industry);
    const customQuestions=questions.split("\n").map(q=>q.trim()).filter(Boolean);
    saveBusinessSettings(scope,{subIndustry:pack.segments.includes(segment)?segment:pack.segments[0],questions:customQuestions.length?customQuestions.map((label,i)=>({id:uid(),label,required:i<2})):undefined});
    if(samples.length){
      const result=await extractionService.extract(scope,samples);
      saveTemplate(scope,result.template);
    }
    setCompleting(false);
    notify("Demo workspace created");
    nav("complete");
  };

  let body: ReactNode;
  if (mode === "signin" || mode === "signup" || mode === "forgot" || mode === "reset") {
    const signup = mode === "signup";
    const forgot = mode === "forgot";
    const reset = mode === "reset";
    body = <>
      <form key={mode} className="settings-form" onSubmit={event => {
        const form = submitData(event);
        const email = reset ? account.email : valueOf(form, "email");
        const password = String(form.get("password") ?? "");
        if (signup) {
          const name = valueOf(form, "name");
          if (!name) return setStatus("Enter your full name.");
          if (password !== form.get("confirm")) return setStatus("The two passwords must match.");
          if (offline) { if (!DEMO) return setStatus(NO_SERVER); setAccount({ name, email }); return nav("workspace"); }
          void live(() => api("POST", "/v1/auth/signup", { body: { name, email, password } }), () => { setAccount({ name, email }); nav("workspace"); });
        } else if (forgot) {
          setAccount(item => ({ ...item, email }));
          if (offline) return setStatus(`No email was sent. ${NO_SERVER}`);
          void live(() => api("POST", "/v1/auth/forgot-password", { body: { email } }), () => setStatus("If that address has an account, a link to set a new password is on its way. It works for 60 minutes."));
        } else if (reset) {
          if (password !== form.get("confirm")) return setStatus("The two passwords must match.");
          nav("signin");
        } else {
          if (offline) return setStatus(`You are not signed in. ${NO_SERVER}${DEMO ? " Close this window to keep using the sample data." : ""}`);
          void live(async () => openWorkspaceWithUnit(await api<Session>("POST", "/v1/auth/login", { body: { email, password } })), () => { notify("Signed in"); onClose(); });
        }
      }}>
        {signup && <label>Full name<input name="name" autoComplete="name" required /></label>}
        {!reset && <label>Work email<input name="email" defaultValue={account.email} type="email" autoComplete="username" placeholder="you@example.test" required /></label>}
        {!forgot && <label>{reset ? "New password" : "Password"}<input name="password" type="password" autoComplete={signup || reset ? "new-password" : "current-password"} minLength={signup || reset ? 8 : 1} required /></label>}
        {(reset || signup) && <label>Confirm password<input name="confirm" type="password" autoComplete="new-password" minLength={8} required /></label>}
        <Btn submit primary disabled={busy}>{busy ? "Please wait…" : signup ? "Continue to setup" : forgot ? "Send recovery link" : reset ? "Reset password" : "Sign in"}<ArrowRight size={14} /></Btn>
      </form>
      {(mode === "signin" || signup) && providers.data?.google && <a className="settings-text-btn" href={`/api/v1/auth/oauth/google/start?returnTo=${encodeURIComponent("/")}`}>Continue with Google</a>}
      <div className="settings-auth-actions">
        {mode === "signin" ? <>
          <button type="button" className="settings-text-btn" onClick={() => nav("signup")}>Create an account</button>
          <button type="button" className="settings-text-btn" onClick={() => nav("forgot")}>Forgot password?</button>
        </> : <button type="button" className="settings-text-btn" onClick={() => nav("signin")}><ArrowLeft size={14} />Back to sign in</button>}
      </div>
    </>;
  } else if (mode === "workspace") {
    body = <form className="settings-form" onSubmit={event => {
      const form = submitData(event);
      const next = { org: valueOf(form, "org"), name: valueOf(form, "workspace"), industry: valueOf(form, "industry"), businessType: valueOf(form, "businessType"), invite: valueOf(form, "invite"), brandName: valueOf(form, "brandName") };
      if (!next.org || !next.name) return setStatus("Enter your business name.");
      if (session) {
        // Live: the organisation and its first business unit are created now; the demo-only setup steps are skipped.
        const segmentName = segment || getPack(next.industry).segments[0];
        const segmentKey = catalog.data?.items.find(t => t.key === next.industry)?.segments.find(x => x.name === segmentName)?.key;
        void live(() => api("POST", "/v1/orgs", { body: { name: next.org, industry: next.industry, ...(segmentKey ? { segment: segmentKey } : {}) } }), () => { setWorkspace(next); setModules(templates[next.industry].modules); nav("complete"); });
        return;
      }
      setWorkspace(next);
      setModules(templates[next.industry].modules);
      setReview(proposal(next.industry));
      nav("configuration");
    }}>
      <div className="settings-fields">
        <label>Business name<input name="org" defaultValue={workspace.org} required /></label>
        <input type="hidden" name="workspace" value={templates[workspace.industry]?.name ?? "My business"} />
        <label>Type of business<select aria-label="Industry" name="industry" value={workspace.industry} onChange={e=>{setWorkspace({...workspace,industry:e.target.value});setSegment("");setQuestions("")}}>{Object.entries(templates).map(([id, item]) => <option key={id} value={id}>{item.name}</option>)}</select></label>
        {!session && <label>Company type<select aria-label="Company type" name="businessType" defaultValue={workspace.businessType}><option>Private limited company</option><option>Partnership</option><option>Sole proprietor</option><option>Non-profit</option><option>Other</option></select></label>}
      </div>
      <label>Sub-industry<select aria-label="Sub-industry" value={segment||getPack(workspace.industry).segments[0]} onChange={e=>setSegment(e.target.value)}>{getPack(workspace.industry).segments.map(name=><option key={name}>{name}</option>)}</select></label>
      {!session && <><label>Brand display name<input name="brandName" defaultValue={workspace.brandName} placeholder="Optional" /></label>
      <label>Invite team members<input name="invite" type="email" multiple defaultValue={workspace.invite} placeholder="Separate sample email addresses with commas" /></label></>}
      <div className="settings-auth-actions">{!session && <Btn onClick={() => nav("signup")}><ArrowLeft size={14} />Back</Btn>}<Btn submit primary disabled={busy}>{session ? "Create workspace" : "Continue"}<ArrowRight size={14} /></Btn></div>
    </form>;
  } else if (mode === "configuration") {
    body = <form className="settings-form" onSubmit={event => {
      submitData(event);
      if (method === "ai" && !description.trim()) return setStatus("Describe your business so the simulator can suggest a starting configuration.");
      if (method === "ai") {
        const industry = guessIndustry(description, workspace.industry);
        if (industry !== workspace.industry) {
          setWorkspace({ ...workspace, industry });
          setModules(templates[industry].modules);
        }
        setReview(proposal(industry));
        nav("review", `Simulated proposal based on the ${templates[industry].name} template.`);
      } else {
        nav("review");
      }
    }}>
      <label>Setup method<select aria-label="Setup method" value={method} onChange={event => { setMethod(event.target.value); setStatus(""); }}><option value="template">Industry template</option><option value="ai">AI-assisted setup (simulated)</option></select></label>
      {method === "ai" ? <label>Describe your business<textarea required value={description} onChange={event => setDescription(event.target.value)} placeholder="We run a Hyderabad training institute. Enquiries go to a counsellor who schedules an admissions call." /></label> :
        <div className="settings-fields">{allModules.map(item => <CheckField key={item} checked={modules.includes(item) || coreModules.includes(item)} disabled={coreModules.includes(item)} onChange={on => setModules(toggleItem(modules, item, on))}>{moduleLabel(item)}</CheckField>)}</div>}
      <div className="settings-auth-actions"><Btn onClick={() => nav("workspace")}><ArrowLeft size={14} />Back</Btn><Btn submit primary>{method === "ai" ? "Generate proposal" : "Review setup"}<ArrowRight size={14} /></Btn></div>
    </form>;
  } else if (mode === "review") {
    body = <form className="settings-form" onSubmit={event => { submitData(event); void complete(review); }}>
      <label>Pipeline stages<input required value={review.stages} onChange={event => setReview({ ...review, stages: event.target.value })} /></label>
      <label>Custom field labels<input value={review.fieldLabels} onChange={event => setReview({ ...review, fieldLabels: event.target.value })} /></label>
      <label>Suggested agents<textarea className="settings-compact-textarea" rows={2} value={review.agents} onChange={event => setReview({ ...review, agents: event.target.value })} /></label>
      <label>Follow-up rule<textarea value={review.followUp} onChange={event => setReview({ ...review, followUp: event.target.value })} /></label>
      <label>Communication template<textarea value={review.reply} onChange={event => setReview({ ...review, reply: event.target.value })} /></label>
      <details><summary>Enabled modules</summary><div className="settings-fields">{allModules.map(item => <CheckField key={item} checked={modules.includes(item) || coreModules.includes(item)} disabled={coreModules.includes(item)} onChange={on => setModules(toggleItem(modules, item, on))}>{moduleLabel(item)}</CheckField>)}</div></details>
      <details><summary>Qualification and quotation setup</summary><label>Qualification questions · optional override<textarea rows={4} value={questions} onChange={e=>setQuestions(e.target.value)} placeholder={getPack(workspace.industry).questions.map(q=>q.label).join("\n")}/></label><label>Existing quotation samples · optional<input type="file" multiple accept=".pdf,.docx,.xlsx,.csv,.jpg,.jpeg,.png" onChange={e=>setSamples(Array.from(e.target.files??[]))}/></label><p className="settings-muted">Upload 5–10 examples to create a layout draft. Review and approve prices after setup.</p></details>
      <details><summary>Dashboard metrics</summary><div className="settings-fields">{widgets.map(item => <CheckField key={item} checked={review.dashboards.includes(item)} onChange={on => setReview({ ...review, dashboards: toggleItem(review.dashboards, item, on) })}>{item}</CheckField>)}</div></details>
      <div className="settings-auth-actions"><Btn onClick={() => nav("configuration")}><ArrowLeft size={14} />Back</Btn><Btn submit primary disabled={completing}>Create my CRM<Check size={14} /></Btn></div>
    </form>;
  } else {
    body = <div className="settings-stack">
      <div className="settings-line"><strong>{workspace.brandName || workspace.name}</strong><span className="settings-status">{templates[workspace.industry].name}</span></div>
      <div className="settings-muted">{workspace.org} · {modules.length} enabled modules</div>
      <Btn primary onClick={onClose}>Open my CRM<ChevronRight size={14} /></Btn>
    </div>;
  }

  return <dialog ref={dialog} className="settings-auth" aria-labelledby="settings-auth-title" onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="settings-auth-panel">
      <div className="settings-line">
        <div className="settings-auth-brand"><span><Building2 size={16} /></span>Cal-Ria-M</div>
        {DEMO && <button type="button" className="settings-text-btn" onClick={onClose}>{session?.org ? "Close" : "Return to demo"}</button>}
      </div>
      {!session&&["workspace","configuration","review","complete"].includes(mode)&&<div className="onboarding-progress"><progress aria-label="Onboarding progress" max={4} value={["workspace","configuration","review","complete"].indexOf(mode)+1}/><small>Step {["workspace","configuration","review","complete"].indexOf(mode)+1} of 4</small></div>}
      <section className="settings-section">
        <header><h1 ref={heading} tabIndex={-1} id="settings-auth-title">{authCopy[mode].title}</h1><p className="settings-muted">{(offline ? undefined : liveCopy[mode]) ?? authCopy[mode].description}</p></header>
        <div className="settings-section-body">
          {offline && DEMO && <div className="settings-message" role="note">The server is not reachable, so this runs as the offline demo: nothing is saved to an account.</div>}
          {status && <div className="settings-message" role="status">{status}</div>}
          {body}
        </div>
      </section>
    </div>
  </dialog>;
}
