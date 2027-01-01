"use client";

import { Tabs } from "./business/ui";
import { Dialog } from "./records";
import {Accordion,AccordionItem} from "@/components/base/accordion/accordion";
import {Meter} from "@/components/base/meter/meter";
import { Drawer, DrawerHeader } from "@/components/base/drawer/drawer";
import { Button } from "@/components/base/buttons/button";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, AudioLines, Bot, Check, ChevronRight, Database, FileText, GitBranch, Globe, History, Plus, Search, Send, ShieldCheck, X, Zap } from "lucide-react";
import { useCRM, uid, money, owners } from "./crm";
import { seedOperations } from "./operations-data";
import { Background, Controls, MarkerType, Position, ReactFlow, useNodesState } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import "./studios.css";

function useStudioData<T>(key: string, initial: T) {
  const current = useCRM(s => s.db[s.workspaceId]?.extra[key] as T | undefined) ?? initial;
  const patch = useCRM(s => s.patch);
  return [current, (next: T) => patch(d => ({ ...d, extra: { ...d.extra, [key]: next } }))] as const;
}

function StudioHeader({ title, details, action }: { title: string; details: string; action?: ReactNode }) {
  return <header className="studio-heading"><div><h1>{title}</h1><p className="muted">{details}</p></div>{action}</header>;
}

function StudioTabs({ tabs, value, onChange }: { tabs: string[]; value: string; onChange: (tab: string) => void }) {
  return <Tabs items={tabs} active={value} onSelect={onChange}/>;
}

function StudioDialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  return <Dialog title={title} onClose={close}>{children}</Dialog>;
}

function exportCSV(filename: string, rows: string[][]) {
  const csv = rows.map(row => row.map(cell => {
    const safe = /^[=+\-@\t\r]/.test(cell) ? "'" + cell : cell;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Intelligence() {
  const leads = useCRM(s => s.db[s.workspaceId].leads);
  const patch = useCRM(s => s.patch);
  const notify = useCRM(s => s.notify);
  const readOnly = useCRM(s => s.role === "Viewer");
  const [view, setView] = useState("All leads");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [active, setActive] = useState("");
  const [merge, setMerge] = useState(false);
  const [reason, setReason] = useState("");
  const [resolvedPairs, setResolvedPairs] = useStudioData<string[]>("studio-reviewed-duplicates", []);
  const pairId = (first: string, second: string) => [first, second].sort().join("/");
  const dupe = (lead: typeof leads[number]) => leads.find(other => other.id !== lead.id && !resolvedPairs.includes(pairId(other.id, lead.id)) && (
    Boolean(lead.email.trim()) && other.email.trim().toLowerCase() === lead.email.trim().toLowerCase()
    || lead.phone.replace(/\D/g, "").length >= 10 && other.phone.replace(/\D/g, "").slice(-10) === lead.phone.replace(/\D/g, "").slice(-10)
  ));
  const current = leads.find(lead => lead.id === active);
  const duplicate = current && dupe(current);
  const validEmail = current && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(current.email);
  const validPhone = current && /^(?:91)?[6-9]\d{9}$/.test(current.phone.replace(/\D/g, ""));
  const disposable = current && /@(?:mailinator\.com|yopmail\.com|guerrillamail\.com)$/i.test(current.email);
  const signals = [
    { match: current?.email && !validEmail, points: 20, reason: "Invalid email format" },
    { match: current?.phone && !validPhone, points: 20, reason: "Invalid phone format" },
    { match: disposable, points: 45, reason: "Known disposable email domain" },
    { match: duplicate, points: 35, reason: "Repeated submission details" },
  ].filter(signal => signal.match);
  const score = Math.min(100, signals.reduce((sum, signal) => sum + signal.points, 0));
  const visible = leads.filter(lead => [lead.name, lead.company, lead.email].some(value => value.toLowerCase().includes(query.toLowerCase())) && ({
    "Verified": lead.verified, "Unverified": !lead.verified, "Suspicious": lead.risk >= 65,
    "Duplicates": Boolean(dupe(lead)), "Enrichment queue": !lead.company || !lead.email,
    "Qualification queue": lead.verified && lead.intent >= 60, "Review required": lead.risk >= 65 || Boolean(dupe(lead))
  }[view] ?? true));
  function verify(ids: string[], state: boolean, note: string) {
    if (readOnly) return;
    const date = new Date().toISOString();
    patch(d => ({ ...d, leads: d.leads.map(lead => ids.includes(lead.id) ? { ...lead, verified: state, activity: [{ id: uid(), text: note, date }, ...lead.activity] } : lead) }));
    setSelected([]);
    notify(`${ids.length} verification record${ids.length === 1 ? "" : "s"} updated`);
  }
  return <div className="studio">
    <StudioHeader title="Lead intelligence" details="Review contact checks, buying intent and signals that need a human decision." action={<span className="badge">Simulated verification</span>}/>
    <div className="studio-metrics">{[["Verified contacts", leads.filter(l => l.verified).length], ["High buying intent", leads.filter(l => l.intent >= 75).length], ["Elevated risk", leads.filter(l => l.risk >= 65).length], ["Possible duplicates", leads.filter(l => dupe(l)).length]].map(([label, count]) => <div className="panel" key={label}><span className="muted">{label}</span><strong>{count}</strong></div>)}</div>
    <section className="panel studio-section">
      <StudioTabs value={view} onChange={v => { setView(v); setSelected([]); }} tabs={["All leads", "Verified", "Unverified", "Suspicious", "Duplicates", "Enrichment queue", "Qualification queue", "Review required"]}/>
      <div className="studio-toolbar"><label className="studio-search"><Search size={16}/><input placeholder="Find a lead" aria-label="Find a lead" value={query} onChange={e => setQuery(e.target.value)}/></label>{selected.length > 0 && !readOnly && <button className="button" onClick={() => verify(selected, true, "Manually verified in intelligence review (simulated)")}>Verify selected ({selected.length})</button>}</div>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Research results"><table><thead><tr><th><input type="checkbox" aria-label="Select all results" checked={visible.length > 0 && visible.every(l => selected.includes(l.id))} onChange={e => setSelected(e.target.checked ? visible.map(l => l.id) : [])}/></th><th>Lead</th><th>Contact verification</th><th>Buying intent</th><th>Fraud risk</th><th>Duplicate check</th><th>Action</th></tr></thead><tbody>{visible.map(l => <tr key={l.id}><td><input type="checkbox" aria-label={`Select ${l.name}`} checked={selected.includes(l.id)} onChange={e => setSelected(e.target.checked ? [...selected, l.id] : selected.filter(id => id !== l.id))}/></td><td><b>{l.name}</b><small>{l.email || "Email missing"}</small></td><td><span className={`studio-status ${l.verified ? "green" : ""}`}>{l.verified ? "100 · Verified" : "0 · Unverified"}</span></td><td>{l.intent}/100</td><td><span className={`studio-status ${l.risk >= 65 ? "amber" : ""}`}>{l.risk}/100</span></td><td>{dupe(l) ? "Possible match" : "No exact match"}</td><td><button className="button" onClick={() => { setActive(l.id); setMerge(false); setReason(""); }}>Review <ChevronRight size={14}/></button></td></tr>)}</tbody></table></div>
      {!visible.length && <p className="studio-empty muted">No leads match this view.</p>}
    </section>
    {current && <StudioDialog title={`Review ${current.name}`} close={() => setActive("")}>
      <div className="studio-dialog-content"><span className="badge">Simulated results</span>
      <dl className="studio-facts"><dt>Email format</dt><dd>{validEmail ? "Valid format" : "Missing or invalid format"}</dd>
      <dt>Phone format</dt><dd>{validPhone ? "Valid Indian mobile format" : "Requires manual check"}</dd>
      <dt>Disposable email</dt><dd>{disposable ? "Known disposable domain" : "No match in demo list"}</dd>
      <dt>Repeat submissions</dt><dd>{duplicate ? `Contact details match ${duplicate.name}` : "No matching contacts in this workspace"}</dd>
      <dt>Contact verification</dt><dd>{current.verified ? "Verified in sample data or manual review" : "Awaiting confirmation"}</dd>
      <dt>Buying intent</dt><dd>{current.intent}/100 · Sample score for {current.stage.toLowerCase()} stage</dd>
      <dt>Fraud risk</dt><dd>{current.risk}/100 stored · {score}/100 from current simulated checks. {signals.length ? signals.map(signal => `${signal.reason} (+${signal.points})`).join(", ") : "No elevated indicators from configured checks."}</dd></dl>
      <div className="studio-actions"><button className="button" disabled={readOnly} onClick={() => {
        const date = new Date().toISOString();
        patch(d => ({ ...d, leads: d.leads.map(l => l.id === current.id ? { ...l, risk: score, activity: [{ id: uid(), text: `Simulated verification checks: fraud risk ${score}/100`, date }, ...l.activity] } : l) }));
        notify("Simulated checks recorded");
      }}><ShieldCheck size={15}/> Run contact checks</button></div>
      <h3>Verification history</h3><ul className="studio-history">{current.activity.filter(a => /verif|merg/i.test(a.text)).map(a => <li key={a.id}>{a.text}<small>{new Date(a.date).toLocaleDateString("en-IN")}</small></li>)}{!current.activity.some(a => /verif|merg/i.test(a.text)) && <li className="muted">No manual review recorded.</li>}</ul>
      {duplicate && <><button className="button" onClick={() => setMerge(!merge)}>{merge ? "Hide merge preview" : "Preview merge"}</button>{merge && <div className="studio-inset"><b>Keep {current.name}</b><p>Combine notes, tags and missing contact fields from {duplicate.name}. The matching lead remains in the workspace for reference.</p><button className="button primary" disabled={readOnly} onClick={() => {
        patch(d => ({ ...d, leads: d.leads.map(l => l.id === current.id ? { ...l, email: l.email || duplicate.email, phone: l.phone || duplicate.phone, custom: { ...duplicate.custom, ...l.custom }, tags: [...new Set([...l.tags, ...duplicate.tags])], activity: [{ id: uid(), text: `Merged details from ${duplicate.name}`, date: new Date().toISOString() }, ...l.activity, ...duplicate.activity.filter(item => !l.activity.some(a => a.id === item.id))] } : l) }));
        setResolvedPairs([...resolvedPairs, pairId(current.id, duplicate.id)]); setMerge(false); notify("Lead details merged and duplicate pair reviewed");
      }}>Confirm merge</button></div>}</>}
      <form onSubmit={e => { e.preventDefault(); const state = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "yes"; verify([current.id], state, `Manual verification override: ${reason}`); setReason(""); }}>
        <label>Override reason<input required value={reason} onChange={e => setReason(e.target.value)} placeholder="Enter your review findings"/></label><div className="studio-actions"><button className="button" value="no" disabled={readOnly}>Mark unverified</button><button className="button primary" value="yes" disabled={readOnly}>Mark verified</button></div>
      </form></div>
    </StudioDialog>}
  </div>;
}

type ResearchJob = { id: string; name: string; url: string; query: string; objective: string; source: string; fields: string[]; schedule: string; date: string };
const researchSeed: ResearchJob[] = [{ id: "research-1", name: "Hyderabad partner landscape", url: "https://example.com", query: "Hyderabad service partners", objective: "Public business discovery", source: "Public directories", fields: ["Organisation", "City", "Specialty"], schedule: "Manual", date: "2026-12-04" }];
const researchCompanies = [
  { name: "Deccan Advisory Collective", city: "Hyderabad", specialty: "Business consulting", confidence: 96 },
  { name: "Lotus Square Partners", city: "Bengaluru", specialty: "Commercial services", confidence: 92 },
  { name: "Harbourline Solutions", city: "Mumbai", specialty: "Operations support", confidence: 85 },
];
function Research() {
  const readOnly = useCRM(s => s.role === "Viewer");
  const [jobs, setJobs] = useStudioData("studio-research", researchSeed);
  const [active, setActive] = useState(jobs[0]?.id);
  const [create, setCreate] = useState(false);
  const [run, setRun] = useState("");
  const [mapping, setMapping] = useState(false);
  const [imports] = useStudioData<string[]>("studio-research-imports", []);
  const [mapField, setMapField] = useState("Organisation");
  const notify = useCRM(s => s.notify);
  const patch = useCRM(s => s.patch);
  const leads = useCRM(s => s.db[s.workspaceId].leads);
  const current = jobs.find(j => j.id === active);
  useEffect(() => {
    if (!run) return;
    const timer = setTimeout(() => setRun(""), 650);
    return () => clearTimeout(timer);
  }, [run]);
  const getCell = (field: string, row: typeof researchCompanies[number]) => ({
    organisation: row.name, company: row.name, name: row.name, city: row.city, location: row.city, specialty: row.specialty, website: "https://example.com"
  }[field.toLowerCase()] ?? "Unavailable in sample");
  const rows = current ? researchCompanies.map(row => current.fields.map(field => getCell(field, row))) : [];
  function createJob(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const read = (key: string) => String(form.get(key) ?? "").trim();
    if (!read("url") && !read("query")) { notify("Enter a website URL or search query"); return; }
    if (read("url") && !/^https?:\/\//i.test(read("url"))) { notify("Enter an HTTP or HTTPS website URL"); return; }
    const fields = read("fields").split(",").map(f => f.trim()).filter(Boolean);
    if (!fields.length) { notify("Add at least one extraction field"); return; }
    const job = { id: uid(), name: read("name"), url: read("url"), query: read("query"), objective: read("objective"), source: read("source"), schedule: read("schedule"), fields: [...new Set(fields)], date: new Date().toISOString() };
    setJobs([job, ...jobs]); setActive(job.id); setRun(job.id); setCreate(false);
  }
  const known = new Set(leads.map(l => l.company.toLowerCase()));
  return <div className="studio">
    <StudioHeader title="Research studio" details="Build extraction tasks for public sources and review structured sample results before import." action={<button className="button primary" disabled={readOnly} onClick={() => setCreate(true)}><Plus size={16}/> New research task</button>}/>
    <div className="studio-split"><section className="panel studio-section"><div className="studio-panel-title"><h2>Research history</h2><span className="badge">{jobs.length}</span></div><div className="studio-stack">{jobs.map(job => <button className="studio-list-button" aria-pressed={job.id === active} key={job.id} onClick={() => { setActive(job.id); setMapping(false); }}><Globe size={16}/><span><b>{job.name}</b><small>{new Date(job.date).toLocaleDateString("en-IN")} · {job.schedule}</small></span><ChevronRight size={15}/></button>)}</div></section>
    <section className="panel studio-section">{current ? <><div className="studio-panel-title"><div><h2>{current.name}</h2><p className="muted">{current.objective} · {current.source}</p></div><span className="badge">{run === current.id ? "Running" : "Simulated"}</span></div>
    {run === current.id ? <div className="studio-empty" role="status"><progress aria-label="Preparing sample results"/> Preparing structured results…</div> : <>
    <div className="studio-toolbar"><span className="muted">{rows.length} sample results · {current.schedule} configuration</span><div className="studio-actions"><button className="button" onClick={() => exportCSV(`research-${current.id}.csv`, [current.fields, ...rows])}>Export CSV</button><button className="button primary" disabled={readOnly || imports.includes(current.id)} onClick={() => { setMapField(current.fields[0]); setMapping(true); }}>{imports.includes(current.id) ? "Imported" : "Review import"}</button></div></div>
    <div className="table-wrap" tabIndex={0} role="region" aria-label="Compared companies"><table><thead><tr>{current.fields.map(f => <th key={f}>{f}</th>)}<th>Confidence</th><th>Reference</th><th>Duplicate</th></tr></thead><tbody>{rows.map((row, index) => <tr key={researchCompanies[index].name}>{row.map((cell, i) => <td key={i}>{cell}</td>)}<td><span className="studio-status green">{researchCompanies[index].confidence}%</span></td><td title={current.url || current.query}>Sample source {index + 1}</td><td>{known.has(researchCompanies[index].name.toLowerCase()) ? "Existing company" : "New"}</td></tr>)}</tbody></table></div></>}</> : <p className="studio-empty muted">Create a task to preview extraction results.</p>}</section></div>
    {create && <StudioDialog title="New research task" close={() => setCreate(false)}><form className="studio-dialog-content" onSubmit={createJob}>
      <label>Project name<input name="name" required placeholder="Regional partner shortlist"/></label><div className="studio-fields"><label>Website URL<input name="url" type="url" placeholder="https://example.com"/></label><label>Search query<input name="query" placeholder="Public business search"/></label></div>
      <label>Objective<select name="objective">{["Public business discovery", "Competitor research", "Market intelligence", "Public property listings", "Company enrichment", "Product research", "Industry research"].map(x => <option key={x}>{x}</option>)}</select></label>
      <div className="studio-fields"><label>Source<select name="source"><option>Public directories</option><option>Company websites</option><option>Public listings</option></select></label><label>Schedule<select name="schedule"><option>Manual</option><option>Weekly preview</option><option>Monthly preview</option></select></label></div>
      <label>Extraction fields, separated by commas<input name="fields" required defaultValue="Organisation, City, Specialty"/></label><p className="muted">Results use fictional public business fixtures. Scheduled runs are configuration previews.</p><div className="studio-actions"><button className="button primary">Run simulation</button></div>
    </form></StudioDialog>}
    {mapping && current && <StudioDialog title="Review import mapping" close={() => setMapping(false)}><form className="studio-dialog-content" onSubmit={e => {
      e.preventDefault();
      const values = [...new Set(researchCompanies.map(row => getCell(mapField, row)))].filter(name => name !== "Unavailable in sample" && !known.has(name.toLowerCase()));
      if (!values.length) { notify("No new valid values for this mapping"); return; }
      const date = new Date().toISOString();
      patch(d => ({ ...d, leads: [...values.map(name => ({ id: uid(), name, company: name, email: "", phone: "", stage: d.stages[0] ?? "New", owner: "Unassigned", source: "Research studio", value: 0, intent: 0, risk: 0, verified: false, created: date, tags: ["Research"], custom: {}, activity: [{ id: uid(), text: `Imported from sample research: ${current.name}`, date }] })), ...d.leads], extra: { ...d.extra, "studio-research-imports": [...imports, current.id] } }));
      setMapping(false); notify(`Imported ${values.length} research leads`);
    }}><label>Map field to lead company<select value={mapField} onChange={e => setMapField(e.target.value)}>{current.fields.map(field => <option key={field}>{field}</option>)}</select></label><p className="muted">Existing lead companies with the same name will be skipped.</p><div className="studio-actions"><button className="button primary">Import to leads</button></div></form></StudioDialog>}
  </div>;
}

type NodeKind = "Trigger" | "Condition" | "Action" | "Delay" | "AI agent" | "Approval";
type FlowNode = { id: string; kind: NodeKind; label: string; config: string; position?: { x: number; y: number } };
type FlowEdge = { from: string; to: string; branch: string };
type FlowRun = { id: string; date: string; result: string; trace: string[] };
type Workflow = { id: string; name: string; published: boolean; enabled: boolean; nodes: FlowNode[]; edges: FlowEdge[]; history: FlowRun[] };
const templates = [
  { name: "Validate and assign new leads", steps: ["New lead received", "Validate contact", "Assign executive"] },
  { name: "Follow up on qualified leads", steps: ["Lead qualified", "Check owner", "Create follow-up"] },
  { name: "Escalate missed follow-ups", steps: ["Follow-up overdue", "Check team", "Notify manager"] },
  { name: "Draft an enquiry reply", steps: ["New enquiry", "Generate reply draft", "Review draft"] },
  { name: "Request appointment feedback", steps: ["Appointment completed", "Check consent", "Draft feedback request"] },
];
const flowKinds: NodeKind[] = ["Trigger", "Condition", "Action", "Delay", "AI agent", "Approval"];
function makeFlow(index: number, id: string): Workflow {
  const template = templates[index];
  return { id, name: template.name, published: false, enabled: false, nodes: template.steps.map((label, i) => ({ id: String(i + 1), label, kind: i === 0 ? "Trigger" : i === 1 ? (index === 3 ? "AI agent" : "Condition") : (index === 3 ? "Approval" : "Action"), config: label })), edges: [{ from: "1", to: "2", branch: "Always" }, { from: "2", to: "3", branch: index === 3 ? "Always" : "Yes" }], history: [] };
}

function validateFlow(workflow: Workflow) {
  const roots = workflow.nodes.filter(n => n.kind === "Trigger");
  if (roots.length !== 1) return "Add exactly one trigger.";
  if (workflow.nodes.some(n => !n.label.trim() || !n.config.trim())) return "Give every step a name and configuration.";
  if (workflow.nodes.length < 2) return "Add at least one connected step.";
  if (workflow.edges.some(e => e.to === roots[0].id)) return "A trigger cannot have an incoming connection.";
  const reached = new Set<string>();
  const visiting = new Set<string>();
  function visit(id: string): boolean {
    if (visiting.has(id)) return false;
    if (reached.has(id)) return true;
    visiting.add(id);
    const valid = workflow.edges.filter(e => e.from === id).every(e => visit(e.to));
    visiting.delete(id);
    reached.add(id);
    return valid;
  }
  if (!visit(roots[0].id)) return "Remove cycles before running the workflow.";
  return reached.size === workflow.nodes.length ? "" : "Connect every step to the trigger.";
}

function FlowCanvas({ workflow, nodeId, select, move, connect }: { workflow: Workflow; nodeId: string; select: (id: string) => void; move: (id: string, position: { x: number; y: number }) => void; connect: (from: string, to: string) => void }) {
  const [nodes, setNodes, changeNodes] = useNodesState<{ id: string; data: { label: ReactNode }; type: string; position: { x: number; y: number }; className: string; selected: boolean; sourcePosition: Position; targetPosition: Position }>([]);
  useEffect(() => {
    setNodes(workflow.nodes.map((node, i) => ({
      id: node.id, type: node.kind === "Trigger" ? "input" : "default",
      data: { label: <><span>{node.kind}</span><b>{node.label}</b></> },
      position: node.position ?? { x: 38 + i % 3 * 198, y: 22 + Math.floor(i / 3) * 140 },
      className: "studio-flow-node",
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      selected: node.id === nodeId,
    })));
  }, [workflow.nodes, nodeId, setNodes]);
  return <div className="studio-flow-canvas"><ReactFlow
    nodes={nodes}
    edges={workflow.edges.map(e => ({ id: `${e.from}-${e.to}-${e.branch}`, source: e.from, target: e.to, label: e.branch === "Always" ? undefined : e.branch, markerEnd: { type: MarkerType.ArrowClosed }, type: "smoothstep" }))}
    onNodesChange={changes => {
      changeNodes(changes);
      // Only the user's own clicks and keys arrive here. onSelectionChange also echoed our own updates and looped on "Add step".
      const picked = changes.find(c => c.type === "select" && c.selected);
      if (picked?.type === "select" && picked.id !== nodeId) select(picked.id);
    }}
    onNodeClick={(_, n) => select(n.id)}
    onNodeDragStop={(_, n) => move(n.id, n.position)}
    onConnect={connection => connect(connection.source, connection.target)}
    defaultViewport={{ x: 8, y: 15, zoom: .85 }}
    deleteKeyCode={null}
    minZoom={.35}
    maxZoom={1.8}
    nodesConnectable
  ><Background/><Controls showInteractive={false}/></ReactFlow></div>;
}

function Automation() {
  const [workflows, setWorkflows] = useStudioData("studio-workflows", [makeFlow(0, "welcome-flow")]);
  const [selected, setSelected] = useState(workflows[0]?.id);
  const [nodeId, setNodeId] = useState("1");
  const [kind, setKind] = useState<NodeKind>("Action");
  const [target, setTarget] = useState("");
  const [branch, setBranch] = useState("Always");
  const [sampleCondition, setSampleCondition] = useState("Yes");
  const [creating, setCreating] = useState(false);
  const [tab, setTab] = useState("Editor");
  const [validation, setValidation] = useState("");
  const flow = workflows.find(w => w.id === selected);
  const node = flow?.nodes.find(n => n.id === nodeId);
  const notify = useCRM(s => s.notify);
  // Real estate keeps its follow-up rules with the other workflows instead of as a second menu item.
  const propertyRules = useCRM(s => s.workspaces.find(w => w.id === s.workspaceId)?.industry === "real" && !["Viewer", "Agent"].includes(s.role));
  function update(next: Workflow, configuration = false) {
    setWorkflows(workflows.map(w => w.id === next.id ? configuration ? { ...next, published: false, enabled: false } : next : w));
    setValidation("");
  }
  function check() {
    if (!flow) return false;
    const error = validateFlow(flow);
    setValidation(error || "Workflow is valid.");
    return !error;
  }
  function test() {
    if (!flow || !check()) return;
    const trace: string[] = [];
    const visited = new Set<string>();
    let approval = false;
    function execute(stepId: string) {
      if (!flow || visited.has(stepId)) return;
      visited.add(stepId);
      const step = flow.nodes.find(n => n.id === stepId);
      if (!step) return;
      trace.push(`${step.kind} · ${step.label}${step.kind === "Approval" ? " · Awaiting simulated approval" : ""}`);
      if (step.kind === "Approval") { approval = true; return; }
      flow.edges.filter(e => e.from === step.id && (step.kind !== "Condition" || e.branch === "Always" || e.branch === sampleCondition)).forEach(e => execute(e.to));
    }
    execute(flow.nodes.find(n => n.kind === "Trigger")!.id);
    update({ ...flow, history: [{ id: uid(), date: new Date().toISOString(), trace, result: approval ? "Awaiting approval" : "Passed" }, ...flow.history] });
    setTab("Execution history"); notify("Local workflow simulation recorded");
  }
  return <div className="studio">
    <StudioHeader title="Automation studio" details="Configure event-driven workflows, test branches and review execution traces." action={<div className="page-actions">{propertyRules && <button className="button" onClick={() => { window.location.hash = "estate/automation"; }}>Property rules <ArrowRight size={15}/></button>}<button className="button primary" onClick={() => setCreating(true)}><Plus size={16}/> New workflow</button></div>}/>
    <section className="panel studio-section"><div className="studio-toolbar"><label className="studio-inline">Workflow<select value={selected} onChange={e => { setSelected(e.target.value); setNodeId(""); setValidation(""); }}>{workflows.map(w => <option value={w.id} key={w.id}>{w.name}</option>)}</select></label><div className="studio-actions">{flow && <><span className="badge">{flow.published ? flow.enabled ? "Published · Enabled" : "Published · Paused" : "Draft"}</span>{flow.published ? <button className="button" onClick={() => update({ ...flow, enabled: !flow.enabled })}>{flow.enabled ? "Pause" : "Enable"}</button> : <button className="button primary" onClick={() => { if (check()) { update({ ...flow, published: true, enabled: true }); notify("Local workflow published"); } }}>Publish locally</button>}</>}</div></div>
      <StudioTabs tabs={["Editor", "Execution history"]} value={tab} onChange={setTab}/>
      {validation && <p className="studio-feedback" role="status">{validation}</p>}
      {flow && tab === "Editor" && <div className="studio-flow-layout"><div className="studio-flow-main"><div className="studio-toolbar"><label className="studio-inline"><span>Step type</span><select value={kind} onChange={e => setKind(e.target.value as NodeKind)}>{flowKinds.map(k => <option key={k}>{k}</option>)}</select></label><button className="button" onClick={() => { const id = uid(); update({ ...flow, nodes: [...flow.nodes, { id, kind, label: `New ${kind.toLowerCase()}`, config: "" }] }, true); setNodeId(id); }}><Plus size={15}/> Add step</button></div>
      <FlowCanvas workflow={flow} nodeId={nodeId} select={id => { setNodeId(id); setTarget(""); }} move={(id, position) => update({ ...flow, nodes: flow.nodes.map(n => n.id === id ? { ...n, position } : n) })} connect={(from, to) => {
        if (from === to || flow.nodes.some(n => n.id === to && n.kind === "Trigger") || flow.edges.some(e => e.from === from && e.to === to && e.branch === "Always")) return;
        update({ ...flow, edges: [...flow.edges, { from, to, branch: "Always" }] }, true);
      }}/>
      <div className="studio-toolbar"><label className="studio-inline">Test condition<select value={sampleCondition} onChange={e => setSampleCondition(e.target.value)}><option>Yes</option><option>No</option></select></label><div className="studio-actions"><button className="button" onClick={check}>Validate</button><button className="button primary" onClick={test}><Zap size={15}/> Test workflow</button></div></div>
      </div><aside className="studio-flow-config">{node ? <><h3>Step configuration</h3>
      <form key={node.id} onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); update({ ...flow, nodes: flow.nodes.map(n => n.id === node.id ? { ...n, label: String(form.get("label")).trim(), config: String(form.get("config")).trim() } : n) }, true); notify("Step configuration saved"); }}>
      <label>Step name<input name="label" defaultValue={node.label} required/></label><label>{node.kind === "Delay" ? "Delay duration" : node.kind === "Condition" ? "Condition expression" : "Configuration"}<textarea name="config" defaultValue={node.config} required/></label><button className="button" type="submit">Save step</button></form>
      <h3>Connections</h3><label>Next step<select value={target} onChange={e => setTarget(e.target.value)}><option value="">Select a step</option>{flow.nodes.filter(n => n.id !== node.id && n.kind !== "Trigger").map(n => <option key={n.id} value={n.id}>{n.label}</option>)}</select></label>
      {node.kind === "Condition" && <label>Branch<select value={branch} onChange={e => setBranch(e.target.value)}><option>Always</option><option>Yes</option><option>No</option></select></label>}
      <button className="button" disabled={!target} onClick={() => { const nextBranch = node.kind === "Condition" ? branch : "Always"; if (flow.edges.some(e => e.from === node.id && e.to === target && e.branch === nextBranch)) { notify("This connection already exists"); return; } update({ ...flow, edges: [...flow.edges, { from: node.id, to: target, branch: nextBranch }] }, true); setTarget(""); }}>Connect step</button>
      <ul className="studio-history">{flow.edges.filter(e => e.from === node.id).map(edge => <li key={`${edge.to}-${edge.branch}`}>{edge.branch} → {flow.nodes.find(n => n.id === edge.to)?.label}<button className="button" aria-label={`Remove ${edge.branch} connection`} onClick={() => update({ ...flow, edges: flow.edges.filter(e => e !== edge) }, true)}><X size={13}/></button></li>)}</ul>
      <button className="button" onClick={() => { update({ ...flow, nodes: flow.nodes.filter(n => n.id !== node.id), edges: flow.edges.filter(e => e.from !== node.id && e.to !== node.id) }, true); setNodeId(""); }}>Remove step</button>
      </> : <p className="muted">Select a step to edit its configuration and connections.</p>}</aside></div>}
      {flow && tab === "Execution history" && <div className="studio-dialog-content">{flow.history.length ? flow.history.map(run => <details className="studio-inset" key={run.id} open={run.id === flow.history[0].id}><summary>{run.result} · {new Date(run.date).toLocaleString("en-IN")}</summary><ol>{run.trace.map((step, i) => <li key={i}>{step}</li>)}</ol></details>) : <p className="muted">Run a workflow test to populate execution history.</p>}</div>}
    </section>
    {creating && <StudioDialog title="Create workflow from template" close={() => setCreating(false)}><div className="studio-dialog-content">{templates.map((item, i) => <button className="studio-list-button" key={item.name} onClick={() => { const next = makeFlow(i, uid()); setWorkflows([...workflows, next]); setSelected(next.id); setNodeId("1"); setTab("Editor"); setCreating(false); }}><GitBranch size={17}/><span><b>{item.name}</b><small>{item.steps.join(" → ")}</small></span><ChevronRight size={14}/></button>)}</div></StudioDialog>}
  </div>;
}

type Agent = { id: string; name: string; description: string; active: boolean; instructions: string; model: string; knowledge: string; tools: string; actions: string; permission: string; trigger: string; approval: boolean; history: { id: string; prompt: string; response: string; date: string; status: string }[] };
const initialAgents: Agent[] = ["Lead qualification", "Lead verification", "Research", "Sales assistance", "Customer support", "Follow-ups", "Voice calling", "WhatsApp communication", "Document intelligence", "Reporting", "Marketing intelligence"].map((name, i) => ({
  id: `agent-${i}`, name, description: `Assists with ${name.toLowerCase()} for this workspace.`, active: i < 3, instructions: `Review workspace evidence for ${name.toLowerCase()} and propose a next step.`, model: "Local balanced", knowledge: "Business playbook", tools: "Read records, Search knowledge", actions: "Suggest next step", permission: "Workspace records", trigger: i < 2 ? "New lead" : "Manual", approval: true, history: []
}));
function AgentStudio() {
  const [agents, setAgents] = useStudioData("studio-agents", initialAgents);
  const [id, setId] = useState(agents[0]?.id);
  const [mode, setMode] = useState("Configuration");
  const [prompt, setPrompt] = useState("");
  const [creating, setCreating] = useState(false);
  const selected = agents.find(a => a.id === id);
  const leads = useCRM(s => s.db[s.workspaceId].leads);
  const notify = useCRM(s => s.notify);
  const save = (next: Agent) => setAgents(agents.map(a => a.id === next.id ? next : a));
  const readAgent = (data: FormData, original: Agent): Agent => ({
    ...original, name: String(data.get("name")).trim(), description: String(data.get("description")).trim(), instructions: String(data.get("instructions")).trim(),
    model: String(data.get("model")), knowledge: String(data.get("knowledge")), tools: String(data.get("tools")), actions: String(data.get("actions")),
    permission: String(data.get("permission")), trigger: String(data.get("trigger")), approval: data.get("approval") === "on"
  });
  return <div className="studio">
    <StudioHeader title="Agent studio" details="Set instructions, permissions and approval rules for workspace agents." action={<button className="button primary" onClick={() => setCreating(true)}><Plus size={16}/> New agent</button>}/>
    <div className="studio-split"><section className="panel studio-section"><div className="studio-panel-title"><h2>Your agents</h2><span className="badge">{agents.filter(a => a.active).length} enabled</span></div><div className="studio-stack">{agents.map(agent => <button className="studio-list-button" aria-pressed={id === agent.id} key={agent.id} onClick={() => { setId(agent.id); setMode("Configuration"); setPrompt(""); }}><Bot size={16}/><span><b>{agent.name}</b><small>{agent.active ? "Enabled" : "Disabled"} · {agent.trigger}</small></span><ChevronRight size={14}/></button>)}</div></section>
    {selected && <section className="panel studio-section"><div className="studio-panel-title"><div><h2>{selected.name}</h2><p className="muted">{selected.description}</p></div><span className="badge">Local simulation</span></div><StudioTabs value={mode} onChange={setMode} tabs={["Configuration", "Playground", "Execution history"]}/>
      {mode === "Configuration" && <form className="studio-dialog-content" key={id} onSubmit={e => { e.preventDefault(); const next = readAgent(new FormData(e.currentTarget), selected); if (!next.name || !next.instructions) return; save(next); notify("Agent configuration saved"); }}>
      <div className="studio-fields"><label>Agent name<input name="name" required defaultValue={selected.name}/></label><label>Model<select name="model" defaultValue={selected.model}><option>Local balanced</option><option>Local fast</option><option>Local detailed</option></select></label></div>
      <label>Description<input name="description" defaultValue={selected.description}/></label><label>Instructions<textarea name="instructions" required defaultValue={selected.instructions}/></label>
      <div className="studio-fields"><label>Knowledge sources<input name="knowledge" defaultValue={selected.knowledge}/></label><label>Available tools<input name="tools" defaultValue={selected.tools}/></label><label>Allowed actions<input name="actions" defaultValue={selected.actions}/></label><label>Record permission<select name="permission" defaultValue={selected.permission}><option>Your records</option><option>Assigned records</option><option>No record access</option></select></label><label>Trigger<select name="trigger" defaultValue={selected.trigger}><option>Manual</option><option>New lead</option><option>Stage changed</option><option>New message</option></select></label><label className="studio-check"><input type="checkbox" name="approval" defaultChecked={selected.approval}/> Require human approval</label></div>
      <div className="studio-actions"><button className="button" type="button" onClick={() => save({ ...selected, active: !selected.active })}>{selected.active ? "Disable" : "Enable"}</button><button className="button" type="button" onClick={() => { const next = { ...selected, id: uid(), name: `${selected.name} copy`, active: false, history: [] }; setAgents([...agents, next]); setId(next.id); notify("Agent duplicated"); }}>Duplicate agent</button><button className="button primary">Save configuration</button></div></form>}
      {mode === "Playground" && <form className="studio-dialog-content" onSubmit={e => {
        e.preventDefault(); const input = prompt.trim(); if (!input) return;
        const target = selected.permission === "Workspace records" ? leads.find(l => input.toLowerCase().includes(l.name.toLowerCase())) : undefined;
        const status = !selected.active ? "Disabled" : selected.approval ? "Preview only" : "Completed";
        const response = !selected.active ? "Enable this agent before running the simulation." : target ? `${target.name} is in ${target.stage}. Their buying intent is ${target.intent}/100. Suggested next step: confirm requirements with ${target.owner || "the record owner"}.` : `Local test used the ${selected.model.toLowerCase()} configuration. Suggested next step: review ${selected.knowledge || "workspace evidence"} and prepare an action for ${selected.name.toLowerCase()}.`;
        save({ ...selected, history: [{ id: uid(), prompt: input, response, status, date: new Date().toISOString() }, ...selected.history] });
      }}><label>Test input<textarea required value={prompt} onChange={e => setPrompt(e.target.value)} placeholder="Review the latest enquiry and suggest a next step."/></label><div className="studio-actions"><button className="button primary"><Zap size={15}/> Run test</button></div>{selected.history[0] && <div className="studio-inset" role="status"><b>{selected.history[0].status}</b><p>{selected.history[0].response}</p></div>}</form>}
      {mode === "Execution history" && <div className="studio-dialog-content"><p className="muted">{selected.history.length} simulations · {selected.history.filter(run => run.status === "Disabled").length} errors</p>{selected.history.map(run => <details key={run.id} className="studio-inset"><summary>{run.status} · {new Date(run.date).toLocaleString("en-IN")}</summary><p><b>{run.prompt}</b></p><p>{run.response}</p></details>)}</div>}
    </section>}</div>
    {creating && <StudioDialog title="Create agent" close={() => setCreating(false)}><form className="studio-dialog-content" onSubmit={e => { e.preventDefault(); const data = new FormData(e.currentTarget); const name = String(data.get("name")).trim(); const instructions = String(data.get("instructions")).trim(); if (!name || !instructions) return; const next = { ...initialAgents[0], id: uid(), name, instructions, description: String(data.get("description")).trim(), active: false, history: [], trigger: "Manual" }; setAgents([...agents, next]); setId(next.id); setCreating(false); setMode("Configuration"); }}>
      <label>Name<input name="name" required/></label><label>Description<input name="description"/></label><label>Instructions<textarea name="instructions" required/></label><div className="studio-actions"><button className="button primary">Create agent</button></div>
    </form></StudioDialog>}
  </div>;
}

type KnowledgeSource = { id: string; title: string; collection: string; kind: string; content: string; access: string; file?: string };
const initialKnowledge: KnowledgeSource[] = [
  { id: "knowledge-1", title: "Enquiry handling playbook", collection: "Business playbook", kind: "Document", access: "All agents", content: "Acknowledge an enquiry within one business day. Record the preferred channel, requested service and expected timeline. Ask permission before arranging a phone follow-up." },
  { id: "knowledge-2", title: "Rescheduling an appointment", collection: "Customer FAQs", kind: "FAQ", access: "Support only", content: "Customers may reschedule a consultation up to 24 hours before their appointment. Offer two available times and update the calendar after they confirm." },
  { id: "knowledge-3", title: "Quotations and taxes", collection: "Business playbook", kind: "Text", access: "All agents", content: "Show the subtotal, approved discount, tax and final amount in INR. The sales owner must approve a quotation before it is shared with a customer." },
];
function Knowledge() {
  const readOnly = useCRM(s => s.role === "Viewer");
  const [sources, setSources] = useStudioData("studio-knowledge", initialKnowledge);
  const [filter, setFilter] = useState("");
  const [scope, setScope] = useState("All collections");
  const [id, setId] = useState(sources[0]?.id);
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState("Text");
  const [processing, setProcessing] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<KnowledgeSource>();
  const [asked, setAsked] = useState(false);
  const active = sources.find(s => s.id === id);
  const notify = useCRM(s => s.notify);
  const collections = ["All collections", ...new Set(sources.map(s => s.collection))];
  const filtered = sources.filter(s => (scope === "All collections" || s.collection === scope) && `${s.title} ${s.content}`.toLowerCase().includes(filter.toLowerCase()));
  useEffect(() => {
    if (!processing) return;
    const timer = setTimeout(() => setProcessing(""), 600);
    return () => clearTimeout(timer);
  }, [processing]);
  return <div className="studio">
    <StudioHeader title="Knowledge base" details="Manage business references and test answers against indexed sample sources." action={<button className="button primary" disabled={readOnly} onClick={() => setAdding(true)}><Plus size={16}/> Add source</button>}/>
    <div className="studio-split"><section className="panel studio-section"><div className="studio-panel-title"><h2>Knowledge sources</h2><Database size={16}/></div><div className="studio-dialog-content"><label>Collection<select value={scope} onChange={e => setScope(e.target.value)}>{collections.map(c => <option key={c}>{c}</option>)}</select></label><label>Search sources<input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Search titles and content"/></label></div><div className="studio-stack">{filtered.map(source => <button className="studio-list-button" key={source.id} aria-pressed={source.id === id} onClick={() => setId(source.id)}><FileText size={16}/><span><b>{source.title}</b><small>{source.kind} · {source.collection}</small></span><ChevronRight size={14}/></button>)}{!filtered.length && <p className="studio-empty muted">No matching sources.</p>}</div></section>
    <div className="studio-stack">{active && <section className="panel studio-section"><div className="studio-panel-title"><div><h2>{active.title}</h2><p className="muted">{active.collection} · {active.kind}</p></div><span className="badge">{processing === active.id ? "Processing" : "Simulated index"}</span></div><div className="studio-dialog-content"><p>{active.content || "The document filename is available. Add text in a source to include excerpts in test answers."}</p>{active.file && <p className="muted">{active.file}</p>}<label>Agent access<select value={active.access} disabled={readOnly} onChange={e => { const access = e.target.value; setSources(sources.map(s => s.id === id ? { ...s, access } : s)); notify("Agent source access updated"); }}><option>All agents</option><option>Support only</option><option>Private</option></select></label></div></section>}
    <section className="panel studio-section"><div className="studio-panel-title"><h2>Test a question</h2></div><form className="studio-dialog-content" onSubmit={e => {
      e.preventDefault();
      const terms = question.toLowerCase().match(/[a-z]{4,}/g) ?? [];
      const candidates = sources.filter(s => s.access !== "Private" && s.id !== processing && s.content && s.kind !== "Website").map(s => ({ source: s, score: terms.filter(term => `${s.title} ${s.content}`.toLowerCase().includes(term)).length })).sort((a, b) => b.score - a.score);
      setAnswer(candidates[0]?.score ? candidates[0].source : undefined); setAsked(true);
    }}><label>Question<input required value={question} onChange={e => setQuestion(e.target.value)} placeholder="How do customers reschedule an appointment?"/></label><div className="studio-actions"><button className="button primary">Test answer</button></div>
    {asked && <div className="studio-inset" role="status">{answer ? <><p>{answer.content}</p><button type="button" className="button" onClick={() => setId(answer.id)}><FileText size={14}/> {answer.title}</button></> : <p>No matching indexed text. Try a term from a source title.</p>}</div>}</form></section></div></div>
    {adding && <StudioDialog title="Add knowledge source" close={() => setAdding(false)}><form className="studio-dialog-content" onSubmit={e => {
      e.preventDefault(); const form = new FormData(e.currentTarget); const file = form.get("file") as File | null; const nextId = uid(); const title = String(form.get("title")).trim(); const collection = String(form.get("collection")).trim();
      if (!title || !collection) return;
      const content = String(form.get("content") || "").trim();
      if (kind === "Website" && !/^https?:\/\//i.test(content)) { notify("Enter an HTTP or HTTPS website URL"); return; }
      setSources([{ id: nextId, title, collection, content, kind, access: String(form.get("access")), file: file?.name }, ...sources]); setId(nextId); setScope("All collections"); setProcessing(nextId); setAdding(false);
    }}><div className="studio-fields"><label>Title<input name="title" required/></label><label>Source type<select value={kind} onChange={e => setKind(e.target.value)}><option>Text</option><option>FAQ</option><option>Website</option><option>Document</option></select></label></div><label>Collection<input name="collection" list="studio-collections" defaultValue="Business playbook" required/><datalist id="studio-collections">{collections.slice(1).map(c => <option key={c}>{c}</option>)}</datalist></label>
    {kind === "Document" && <label>Document<input type="file" name="file" required accept=".pdf,.txt,.md,.docx"/></label>}{kind === "Website" ? <label>Website URL<input name="content" type="url" required placeholder="https://example.com"/></label> : <label>{kind === "Document" ? "Optional excerpt" : "Source text"}<textarea name="content" required={kind !== "Document"}/></label>}
    <label>Agent access<select name="access"><option>All agents</option><option>Support only</option><option>Private</option></select></label><div className="studio-actions"><button className="button primary">Index sample source</button></div></form></StudioDialog>}
  </div>;
}

type VoiceConfig = { name: string; language: string; voice: string; script: string; knowledge: string; inbound: boolean; outbound: boolean; consent: boolean; campaign: string };
type VoiceCall = { id: string; customer: string; date: string; language: string; direction: string; consent: boolean; outcome: string; transcript: string[]; summary: string };
const voiceSeed: VoiceConfig = { name: "Follow-up desk", language: "English", voice: "Ananya", script: "Hello, I am calling to confirm your enquiry. Is this a convenient time?", knowledge: "Enquiry handling playbook", inbound: true, outbound: false, consent: true, campaign: "Appointment confirmations" };
const callSeed: VoiceCall[] = [{ id: "sample-call", customer: "Nivedita Rao", date: "2026-12-05T09:30:00", language: "English", direction: "Inbound", consent: true, outcome: "Follow-up requested", transcript: ["Agent: Thanks for calling. How can I help?", "Customer: I would like available consultation dates after Friday.", "Agent: A coordinator can follow up with two available dates."], summary: "The customer asked for dates after Friday. No appointment was confirmed." }];
function Voice() {
  const readOnly = useCRM(s => s.role === "Viewer");
  const [config, setConfig] = useStudioData("studio-voice-config", voiceSeed);
  const [calls, setCalls] = useStudioData("studio-voice-calls", callSeed);
  const [view, setView] = useState("Call history");
  const [id, setId] = useState(calls[0]?.id);
  const [line, setLine] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [handover, setHandover] = useStudioData<string[]>("studio-voice-handovers", []);
  const notify = useCRM(s => s.notify);
  const active = calls.find(call => call.id === id);
  const transcriptLength = active?.transcript.length ?? 0;
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (line >= transcriptLength - 1) setPlaying(false);
      else setLine(line + 1);
    }, 1850);
    return () => clearTimeout(timer);
  }, [line, playing, transcriptLength]);
  function simulate() {
    if (!config.inbound && !config.outbound) { notify("Enable an inbound or outbound simulation first"); return; }
    if (config.outbound && !config.inbound && !config.consent) { notify("Record sample consent before simulating outbound calls"); return; }
    const lines = config.language === "Hindi" ? ["ग्राहक: मुझे अगले सप्ताह के समय बताइए।", "एजेंट: हमारी टीम उपलब्ध समय की पुष्टि करेगी।"] : config.language === "Telugu" ? ["వినియోగదారు: వచ్చే వారం అందుబాటులో ఉన్న సమయాలు కావాలి.", "ఏజెంట్: మా బృందం సమయాలను నిర్ధారిస్తుంది."] : ["Customer: Could you share next week's appointment options?", "Agent: Our team will confirm available times."];
    const call: VoiceCall = { id: uid(), customer: "Demo customer", date: new Date().toISOString(), language: config.language, direction: config.inbound ? "Inbound" : "Outbound", consent: config.consent, outcome: "Follow-up requested", transcript: [`Opening script: ${config.script}`, ...lines], summary: "The demo customer requested next week's appointment options. Confirm availability before scheduling." };
    setCalls([call, ...calls]); setId(call.id); setPlaying(false); setLine(-1); setView("Call history"); notify("Sample call added");
  }
  return <div className="studio">
    <StudioHeader title="Voice studio" details="Configure a multilingual voice agent and review mock call outcomes." action={<button className="button primary" disabled={readOnly} onClick={simulate}><AudioLines size={16}/> Simulate call</button>}/>
    <div className="studio-metrics">{[["Sample calls", calls.length], ["Follow-ups requested", calls.filter(c => c.outcome === "Follow-up requested").length], ["Consent recorded", calls.filter(c => c.consent).length], ["Human handovers", handover.length]].map(([label, value]) => <div className="panel" key={label}><span className="muted">{label}</span><strong>{value}</strong></div>)}</div>
    <section className="panel studio-section"><StudioTabs tabs={["Call history", "Agent configuration"]} value={view} onChange={setView}/>
    {view === "Call history" && <div className="studio-flow-layout studio-voice-layout"><div className="studio-stack">{calls.map(c => <button key={c.id} className="studio-list-button" aria-pressed={c.id === id} onClick={() => { setId(c.id); setPlaying(false); setLine(-1); }}><AudioLines size={16}/><span><b>{c.customer}</b><small>{new Date(c.date).toLocaleDateString("en-IN")} · {c.direction}</small></span><ChevronRight size={14}/></button>)}</div>
    {active && <div className="studio-flow-config"><h3>{active.customer}</h3><dl className="studio-facts"><dt>Language</dt><dd>{active.language}</dd><dt>Consent</dt><dd>{active.consent ? "Recorded in sample" : "Unavailable"}</dd><dt>Outcome</dt><dd>{active.outcome}</dd><dt>Summary</dt><dd>{active.summary}</dd><dt>Objections</dt><dd>Customer requested alternate dates.</dd><dt>Recommended action</dt><dd>Confirm availability and contact the customer through their preferred channel.</dd></dl><div className="studio-actions"><button className="button" onClick={() => { if (playing) { setPlaying(false); return; } setLine(line < 0 || line === transcriptLength - 1 ? 0 : line); setPlaying(true); }}>{playing ? "Pause transcript" : "Play transcript"}</button><button className="button" disabled={readOnly || handover.includes(active.id)} onClick={() => { setHandover([...handover, active.id]); notify("Human handover recorded"); }}>{handover.includes(active.id) ? "Handover recorded" : "Request handover"}</button></div><p className="muted">Transcript playback preview · Audio recording unavailable</p><ol className="studio-transcript">{active.transcript.map((text, index) => <li className={index === line ? "current" : ""} key={text}>{text}</li>)}</ol></div>}</div>}
    {view === "Agent configuration" && <form className="studio-dialog-content" onSubmit={e => {
      e.preventDefault(); const form = new FormData(e.currentTarget); setConfig({ name: String(form.get("name")).trim(), language: String(form.get("language")), voice: String(form.get("voice")), script: String(form.get("script")), knowledge: String(form.get("knowledge")), campaign: String(form.get("campaign")), inbound: form.has("inbound"), outbound: form.has("outbound"), consent: form.has("consent") }); notify("Voice configuration saved");
    }}><div className="studio-fields"><label>Agent name<input name="name" required defaultValue={config.name}/></label><label>Campaign<input name="campaign" defaultValue={config.campaign}/></label><label>Language<select name="language" defaultValue={config.language}><option>English</option><option>Hindi</option><option>Telugu</option></select></label><label>Voice<select name="voice" defaultValue={config.voice}><option>Ananya</option><option>Arjun</option><option>Maya</option></select></label></div><label>Opening script<textarea name="script" required defaultValue={config.script}/></label><label>Business knowledge<input name="knowledge" defaultValue={config.knowledge}/></label><div className="studio-actions"><label className="studio-check"><input type="checkbox" name="inbound" defaultChecked={config.inbound}/> Inbound enabled</label><label className="studio-check"><input type="checkbox" name="outbound" defaultChecked={config.outbound}/> Outbound enabled</label><label className="studio-check"><input type="checkbox" name="consent" defaultChecked={config.consent}/> Sample consent recorded</label><button className="button primary" disabled={readOnly}>Save configuration</button></div></form>}</section>
  </div>;
}

export function Studios({ page }: { page: string }) {
  const key = useCRM(s => s.workspaceId);
  const Component = { intelligence: Intelligence, research: Research, agents: AgentStudio, voice: Voice, automation: Automation, knowledge: Knowledge }[page];
  return Component ? <Component key={key}/> : null;
}

type CopilotAction = { id: string; mode: "task" | "quote"; title: string; leadId: string; owner: string; date: string; value: number; status: "pending" | "approved" | "rejected" };
type CopilotMessage = { id: string; prompt: string; text: string; evidence: string; chart?: { label: string; value: number }[]; sources: { name: string; detail: string }[]; action?: CopilotAction; attachment?: string };
type CopilotThread = { id: string; title: string; messages: CopilotMessage[] };
const questions = ["Show high-priority leads", "Find duplicate enquiries", "Summarise this customer", "Recommend the next follow-up", "Create a follow-up task", "Generate a quotation draft", "Analyse sales conversion", "Identify overdue payments", "Compare campaign performance"];
type OperationalRecord = { id: string; title: string; [key: string]: string };

function CopilotWorkspace({ onClose, recordId }: { onClose: () => void; recordId?: string }) {
  const workspaceId = useCRM(s => s.workspaceId);
  const data = useCRM(s => s.db[workspaceId]);
  const workspace = useCRM(s => s.workspaces.find(w => w.id === workspaceId));
  const notify = useCRM(s => s.notify);
  const patch = useCRM(s => s.patch);
  const [threads, setThreads] = useStudioData<CopilotThread[]>("studio-copilot", []);
  const [threadId, setThreadId] = useState<string | undefined>(threads[0]?.id);
  const [text, setText] = useState("");
  const [attachment, setAttachment] = useState("");
  const [history, setHistory] = useState(false);
  const [source, setSource] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const thread = threads.find(t => t.id === threadId);
  const leads = data.leads;
  const role = useCRM(s => s.role);
  const seed = seedOperations(leads, [...new Set([...owners, ...leads.map(l => l.owner).filter(Boolean), "Unassigned"])], workspace?.industry ?? "general");
  const ops = { ...seed, ...(data.extra.ops ?? {}) as Record<string, OperationalRecord[]> };
  const context = leads.find(l => l.id === recordId);
  useEffect(() => {
    if (panel.current) panel.current.scrollTop = panel.current.scrollHeight;
  }, [thread?.messages.length]);
  function ask(prompt: string) {
    if (!prompt.trim()) return;
    const q = prompt.toLowerCase();
    const lead = leads.find(item => q.includes(item.name.toLowerCase())) ?? context ?? [...leads].sort((a, b) => b.intent - a.intent)[0];
    const leadSource = lead ? [{ name: lead.name, detail: `${lead.stage} · ${lead.owner || "Unassigned"} · ${lead.intent}/100 intent` }] : [];
    const basic = { id: uid(), prompt: prompt.trim(), attachment, text: "", evidence: "", sources: [] as CopilotMessage["sources"] };
    let reply: CopilotMessage;
    if (/duplicate/.test(q)) {
      const duplicates = leads.filter(item => item.email && leads.some(other => other.id !== item.id && other.email.toLowerCase().trim() === item.email.toLowerCase().trim()));
      reply = { ...basic, text: duplicates.length ? `${duplicates.length} records share an email address. Review the pairs in Lead intelligence.` : "No matching email addresses were found in this workspace.", evidence: "Compared lowercase, trimmed email addresses on current lead records.", sources: duplicates.slice(0, 6).map(l => ({ name: l.name, detail: l.email })) };
    } else if (/create.*task|(?:generate|draft).*quotation/.test(q) && lead) {
      const mode = q.includes("quotation") ? "quote" : "task";
      const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      reply = { ...basic, text: "Review the record preview before creating it.", evidence: "The preview uses the selected or highest-intent lead and defaults to tomorrow.", sources: leadSource, action: { id: uid(), mode, title: mode === "task" ? `Follow up with ${lead.name}` : `Quotation for ${lead.name}`, leadId: lead.id, owner: lead.owner, date, value: lead.value, status: "pending" } };
    } else if (/summari|recommend.*follow/.test(q) && lead) {
      reply = { ...basic, text: `${lead.name} is in ${lead.stage}, has ${lead.intent}/100 buying intent and ${lead.verified ? "verified" : "unverified"} contact details. ${lead.activity[0]?.text ? `Latest activity: ${lead.activity[0].text}. ` : ""}Next step: ${lead.verified ? "confirm requirements and timeline" : "confirm contact details"} with the record owner.`, evidence: "Used the named or selected record. When neither is specified, the highest-intent lead is used.", sources: leadSource };
    } else if (/conversion/.test(q)) {
      reply = { ...basic, text: `The workspace has ${leads.length} leads across ${data.stages.length} stages. Current stage distribution is listed below.`, evidence: "Counted current stage snapshots. Historical conversion requires stage-transition data over a defined period.", chart: data.stages.map(label => ({ label, value: leads.filter(l => l.stage === label).length })), sources: data.stages.map(stage => ({ name: stage, detail: `${leads.filter(l => l.stage === stage).length} leads` })) };
    } else if (/overdue|payment/.test(q)) {
      const today = new Date().toISOString().slice(0, 10);
      const overdue = (ops.payments ?? []).filter(p => Boolean(p.date) && p.date < today && !/paid|completed/i.test(p.status ?? ""));
      reply = { ...basic, text: overdue.length ? `${overdue.length} payment records are past due.` : "No overdue payments were found among locally saved payment records.", evidence: "Compared saved due dates against today and excluded paid or completed records.", sources: overdue.map(p => ({ name: p.title, detail: p.date })) };
    } else if (/campaign/.test(q) && ops.marketing?.length) {
      const campaigns = [...ops.marketing].sort((a, b) => Number(b.conversions) - Number(a.conversions));
      reply = { ...basic, text: `${campaigns[0].title} has the most recorded conversions.`, evidence: "Ranked workspace campaigns by recorded conversions and calculated cost per conversion from reported spend.", chart: campaigns.map(c => ({ label: c.title, value: Number(c.conversions) || 0 })), sources: campaigns.map(c => ({ name: c.title, detail: `${c.conversions} conversions · ${Number(c.conversions) ? money(Number(c.amount) / Number(c.conversions)) : "—"} per conversion` })) };
    } else if (/campaign|source/.test(q)) {
      const counts = [...new Set(leads.map(l => l.source))].map(name => ({ name, count: leads.filter(l => l.source === name).length })).sort((a, b) => b.count - a.count);
      reply = { ...basic, text: counts[0] ? `${counts[0].name} has the most linked leads (${counts[0].count}).` : "No source data yet.", evidence: "Compared current lead counts by attributed source.", sources: counts.map(c => ({ name: c.name, detail: `${c.count} leads` })) };
    } else {
      const priority = leads.filter(l => l.intent >= 75).sort((a, b) => b.intent - a.intent).slice(0, 5);
      reply = { ...basic, text: priority.length ? `Here are the top ${priority.length} leads by buying intent. Contact checks and fraud risk can be reviewed in Lead intelligence.` : "No workspace leads currently meet the buying intent threshold.", evidence: "Selected leads with buying intent of at least 75/100 and sorted them by score.", sources: priority.map(l => ({ name: l.name, detail: `${l.intent}/100 · ${l.stage}` })) };
    }
    if (thread) setThreads(threads.map(t => t.id === thread.id ? { ...t, messages: [...t.messages, reply] } : t));
    else { const next = { id: uid(), title: prompt.slice(0, 48), messages: [reply] }; setThreads([next, ...threads]); setThreadId(next.id); }
    setText(""); setAttachment("");
  }
  function decide(message: CopilotMessage, status: "approved" | "rejected") {
    const action = message.action;
    if (!action || action.status !== "pending") return;
    const targetModule = action.mode === "task" ? "tasks" : "quotes";
    if (status === "approved" && (role === "Viewer" || !data.modules.includes(targetModule))) {
      notify(role === "Viewer" ? "Viewer access cannot create records" : "This module is disabled for the workspace");
      return;
    }
    if (status === "approved" && !leads.some(l => l.id === action.leadId)) { notify("The referenced lead is no longer available"); return; }
    patch(d => {
      const currentThreads = (d.extra["studio-copilot"] ?? []) as CopilotThread[];
      const saved = currentThreads.flatMap(t => t.messages).find(m => m.id === message.id)?.action;
      if (saved?.status !== "pending") return d;
      const nextThreads = currentThreads.map(t => ({ ...t, messages: t.messages.map(m => m.id === message.id ? { ...m, action: { ...action, status } } : m) }));
      const nextExtra = { ...d.extra, "studio-copilot": nextThreads };
      if (status === "rejected") return { ...d, extra: nextExtra };
      const records = (d.extra.ops ?? {}) as Record<string, OperationalRecord[]>;
      const collection = action.mode === "task" ? "tasks" : "quotes";
      const nextRecord: OperationalRecord = action.mode === "task"
        ? { id: action.id, title: action.title, owner: action.owner, status: "Open", date: action.date, kind: "Follow-up", priority: "Normal", customer: action.leadId, reminder: "On due date", recurrence: "Once" }
        : { id: action.id, title: action.title, owner: action.owner, status: "Draft", date: action.date, customer: action.leadId, amount: String(action.value), tax: "18", discount: "0", lines: JSON.stringify([{ title: "Proposed service", quantity: 1, rate: action.value }]) };
      return { ...d, extra: { ...nextExtra, ops: { ...records, [collection]: [...(records[collection] ?? seed[collection] ?? []), nextRecord] } }, leads: d.leads.map(l => l.id === action.leadId ? { ...l, activity: [{ id: uid(), text: `Copilot created ${action.title}`, date: new Date().toISOString() }, ...l.activity] } : l) };
    });
    notify(status === "approved" ? `${action.mode === "task" ? "Task" : "Quotation draft"} created` : "Suggested action rejected");
  }
  return <Drawer isOpen onOpenChange={open => { if (!open) onClose(); }} aria-label="CRM Copilot" size="lg">
    <DrawerHeader title="CRM Copilot"/>
    <div className="studio-copilot">
      <div className="studio-copilot-bar"><span className="muted"><Bot size={15}/> {context?.name || workspace?.name || "Workspace"} · Simulation</span><div className="studio-actions"><button className="button" aria-pressed={history} onClick={() => setHistory(!history)}><History size={15}/> History</button><button className="button" onClick={() => { setThreadId(undefined); setHistory(false); input.current?.focus(); }}><Plus size={15}/> New</button></div></div>
      {history && <div className="studio-copilot-history">{threads.length ? threads.map(t => <button className="studio-list-button" key={t.id} aria-pressed={t.id === threadId} onClick={() => { setThreadId(t.id); setHistory(false); }}><History size={15}/><span>{t.title}</span><ChevronRight size={14}/></button>) : <p className="muted">No saved conversations.</p>}</div>}
      <div ref={panel} className="studio-copilot-body" aria-live="polite">
      {!thread && <><h3>What would you like to review?</h3><div className="studio-suggestions">{questions.map(q => <button className="button" key={q} onClick={() => ask(q)}>{q}<ArrowRight size={14}/></button>)}</div></>}
      {thread?.messages.map(message => <article key={message.id} className="studio-copilot-pair"><div className="studio-prompt">{message.prompt}{message.attachment && <small>Attached locally: {message.attachment}</small>}</div><div className="studio-inset"><p>{message.text}</p>
        {message.chart && <div className="studio-copilot-chart" aria-label="Comparison chart">{message.chart.map(bar => <div key={bar.label}><span>{bar.label}</span><Meter minValue={0} maxValue={Math.max(1,...message.chart!.map(item=>item.value))} value={bar.value} aria-label={bar.label} showValueLabel={false}/><b>{bar.value}</b></div>)}</div>}
        {message.sources.length > 0 && <div className="table-wrap" tabIndex={0} role="region" aria-label="Evidence behind this answer"><table><thead><tr><th>CRM reference</th><th>Evidence</th></tr></thead><tbody>{message.sources.map((item, i) => <tr key={i}><td><button type="button" className="studio-source-link" aria-expanded={source === `${message.id}-${i}`} onClick={() => setSource(source === `${message.id}-${i}` ? "" : `${message.id}-${i}`)}>{item.name}</button></td><td>{item.detail}</td></tr>)}</tbody></table></div>}
        {message.sources.some((_, i) => source === `${message.id}-${i}`) && <p className="muted"><FileText size={13}/> Source: your current records</p>}
        <Accordion><AccordionItem title="Evidence summary"><p>{message.evidence}</p></AccordionItem></Accordion>
        {message.action && <div className="studio-inset"><b>{message.action.title}</b><p>{message.action.owner || "Unassigned"} · {message.action.date}{message.action.mode === "quote" ? ` · ${money(message.action.value)}` : ""}</p>{message.action.status === "pending" ? <div className="studio-actions"><button className="button" onClick={() => decide(message, "rejected")}>Reject</button><button className="button primary" disabled={role === "Viewer" || !data.modules.includes(message.action.mode === "task" ? "tasks" : "quotes")} onClick={() => decide(message, "approved")}><Check size={15}/> Approve and create</button></div> : <span className="badge">{message.action.status === "approved" ? "Approved" : "Rejected"}</span>}</div>}
      </div></article>)}</div>
      <form className="studio-copilot-form" onSubmit={e => { e.preventDefault(); ask(text); }}>
        <textarea ref={input} aria-label="Ask CRM Copilot" placeholder="Ask about your workspace…" value={text} onChange={e => setText(e.target.value)} required/>
        <div className="studio-actions"><label className="studio-file">Attach file<input type="file" onChange={e => setAttachment(e.target.files?.[0]?.name ?? "")}/></label>{attachment && <small>{attachment}</small>}<Button type="submit" aria-label="Send to Copilot"><Send size={15}/> Send</Button></div>
      </form>
    </div>
  </Drawer>;
}
export function Copilot(props: { onClose: () => void; recordId?: string }) {
  const workspaceId = useCRM(s => s.workspaceId);
  return <CopilotWorkspace key={workspaceId} {...props}/>;
}
