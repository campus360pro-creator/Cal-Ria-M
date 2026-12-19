"use client";
import { Switch } from "@/components/base/switch/switch";
import type { ReactNode } from "react";

/** Small building blocks of the settings screens, shared by the demo screens and the live ones. */
export function Btn({ children, onClick, primary, submit, disabled }: {
  children: ReactNode; onClick?: () => void; primary?: boolean; submit?: boolean; disabled?: boolean;
}) {
  return <button type={submit ? "submit" : "button"} className={`settings-btn${primary ? " primary" : ""}`} onClick={onClick} disabled={disabled}>{children}</button>;
}

export function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <section className="settings-section">
    <header><h2>{title}</h2>{description && <p className="settings-muted">{description}</p>}</header>
    <div className="settings-section-body">{children}</div>
  </section>;
}

export function Table({ headers, children }: { headers: string[]; children: ReactNode }) {
  return <div className="settings-table-wrap"><table className="settings-table">
    <thead><tr>{headers.map(header => <th key={header} scope="col">{header}</th>)}</tr></thead>
    <tbody>{children}</tbody>
  </table></div>;
}

export function CheckField({ children, checked, disabled, onChange }: { children: ReactNode; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) {
  return <Switch isSelected={checked} isDisabled={disabled} onChange={onChange}>{children}</Switch>;
}
