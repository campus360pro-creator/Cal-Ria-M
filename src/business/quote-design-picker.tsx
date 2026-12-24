'use client'
import type {QuoteDraft,QuoteTheme} from './contracts'
import {THEMES} from './quote-themes'

/** Every theme by name. Picking one changes the look and nothing else; the page beside it shows it. */
export function ThemePicker({draft,onSelect}:{draft:QuoteDraft;onSelect:(key:QuoteTheme)=>void}){
 return <div className="tpl-list" role="radiogroup" aria-label="Theme">
  {THEMES.map(theme=><button key={theme.key} type="button" role="radio" aria-checked={draft.template.theme===theme.key} className="tpl-option" onClick={()=>onSelect(theme.key)}>
   <strong>{theme.name}</strong><small>{theme.description}</small>
  </button>)}
 </div>
}
