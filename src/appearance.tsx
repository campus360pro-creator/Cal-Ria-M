'use client'
import {useEffect,useSyncExternalStore} from 'react'
import {RiCheckLine,RiRefreshLine} from '@remixicon/react'
import {Button} from '@/components/base/buttons/button'
import {cx} from '@/utils/cx'
import {useCRM} from './crm'

export type Appearance={
 palette:'teal'|'ocean'|'indigo'|'ember'|'fern'|'rose'
 surface:'glass'|'solid'
 scene:'clear'|'mist'|'sage'|'sand'|'blush'
 text:'s'|'m'|'l'|'xl'
 density:'comfortable'|'compact'
 radius:'soft'|'round'|'square'
 motion:'full'|'calm'
 orbs:boolean
}
const KEY='calriam:appearance'
export const defaultAppearance:Appearance={palette:'teal',surface:'glass',scene:'clear',text:'m',density:'comfortable',radius:'round',motion:'full',orbs:true}
let value:Appearance=defaultAppearance
const subs=new Set<()=>void>()
function read(){try{return {...defaultAppearance,...JSON.parse(localStorage.getItem(KEY)||'{}')} as Appearance}catch{return defaultAppearance}}
export function applyAppearance(a:Appearance){
 const el=document.documentElement
 el.dataset.palette=a.palette;el.dataset.surface=a.surface;el.dataset.scene=a.scene;el.dataset.text=a.text
 el.dataset.density=a.density;el.dataset.radius=a.radius;el.dataset.motion=a.motion;el.dataset.orbs=String(a.orbs)
}
export function setAppearance(change:Partial<Appearance>){value={...value,...change};localStorage.setItem(KEY,JSON.stringify(value));applyAppearance(value);subs.forEach(f=>f())}
export function useAppearance(){
 return useSyncExternalStore(f=>{subs.add(f);return ()=>subs.delete(f)},()=>value,()=>defaultAppearance)
}
/** Call once in the shell: loads saved choices and applies them before paint. */
export function useAppearanceBoot(){useEffect(()=>{value=read();applyAppearance(value);subs.forEach(f=>f())},[])}

const PALETTES:{id:Appearance['palette'];label:string}[]=[{id:'teal',label:'Lagoon'},{id:'ocean',label:'Ocean'},{id:'indigo',label:'Indigo'},{id:'ember',label:'Ember'},{id:'fern',label:'Fern'},{id:'rose',label:'Rose'}]
const SCENES:{id:Appearance['scene'];label:string}[]=[{id:'clear',label:'Clear'},{id:'mist',label:'Mist'},{id:'sage',label:'Sage'},{id:'sand',label:'Sand'},{id:'blush',label:'Blush'}]

function Choice<T extends string>({label,hint,value,options,onChange}:{label:string;hint:string;value:T;options:{id:T;label:string}[];onChange:(v:T)=>void}){
 return <div className="ap-row">
  <div><p className="text-body-medium text-text-primary">{label}</p><p className="text-body-2-regular text-text-tertiary">{hint}</p></div>
  <div className="ap-seg" role="radiogroup" aria-label={label}>{options.map(o=><button key={o.id} type="button" role="radio" aria-checked={value===o.id} className={cx('ap-seg-item',value===o.id&&'is-on')} onClick={()=>onChange(o.id)}>{o.label}</button>)}</div>
 </div>
}

export function AppearancePanel(){
 const a=useAppearance(); const {theme,toggleTheme}=useCRM()
 return <div className="ap-layout">
  <section className="ap-form">
   <header className="ap-head"><div><h2 className="text-title-3-semibold text-text-primary">Appearance</h2><p className="text-body-2-regular text-text-tertiary">Restyle the CRM live. Saved on this device.</p></div>
    <Button variant="secondary" leadingIcon={RiRefreshLine} onClick={()=>{setAppearance(defaultAppearance);if(theme==='dark')toggleTheme()}}>Reset to defaults</Button></header>
   <Choice label="Theme" hint="Light for bright offices, dark for long shifts." value={theme as 'light'|'dark'} options={[{id:'light',label:'Light'},{id:'dark',label:'Dark'}]} onChange={v=>{if(v!==theme)toggleTheme()}}/>
   <div className="ap-row">
    <div><p className="text-body-medium text-text-primary">Palette</p><p className="text-body-2-regular text-text-tertiary">Buttons, the tab pill, focus and charts. Match the client&apos;s brand.</p></div>
    <div className="ap-swatches" role="radiogroup" aria-label="Palette">{PALETTES.map(p=><button key={p.id} type="button" role="radio" aria-checked={a.palette===p.id} className={cx('ap-swatch',a.palette===p.id&&'is-on')} data-swatch={p.id} onClick={()=>setAppearance({palette:p.id})}><span className="ap-dot" aria-hidden>{a.palette===p.id&&<RiCheckLine size={12}/>}</span>{p.label}</button>)}</div>
   </div>
   <Choice label="Panels" hint="Glass lets the background show through; Solid is calmer and easier to read." value={a.surface} options={[{id:'glass',label:'Glass'},{id:'solid',label:'Solid'}]} onChange={v=>setAppearance({surface:v})}/>
   <Choice label="Background" hint="A soft tint behind the panels." value={a.scene} options={SCENES} onChange={v=>setAppearance({scene:v})}/>
   <Choice label="Text size" hint="L or XL suits reception desks and shared screens." value={a.text} options={[{id:'s',label:'S'},{id:'m',label:'M'},{id:'l',label:'L'},{id:'xl',label:'XL'}]} onChange={v=>setAppearance({text:v})}/>
   <Choice label="Density" hint="Compact fits more rows for busy telecallers." value={a.density} options={[{id:'comfortable',label:'Comfortable'},{id:'compact',label:'Compact'}]} onChange={v=>setAppearance({density:v})}/>
   <Choice label="Corners" hint="How round cards and buttons are." value={a.radius} options={[{id:'square',label:'Crisp'},{id:'soft',label:'Soft'},{id:'round',label:'Round'}]} onChange={v=>setAppearance({radius:v})}/>
   <Choice label="Motion" hint="Calm lands everything at rest. Respects the device's reduced-motion setting too." value={a.motion} options={[{id:'full',label:'Full'},{id:'calm',label:'Calm'}]} onChange={v=>setAppearance({motion:v})}/>
   <Choice label="Ambient shapes" hint="Soft coloured shapes drifting behind the glass." value={a.orbs?'on':'off'} options={[{id:'on',label:'On'},{id:'off',label:'Off'}]} onChange={v=>setAppearance({orbs:v==='on'})}/>
  </section>
  <aside className="ap-preview" aria-label="Preview">
   <p className="text-caption-1-semibold text-text-tertiary">PREVIEW</p>
   <div className="ap-preview-stat"><span className="text-title-2-medium text-text-primary">₹4.13 Cr</span><span className="text-body-2-regular text-text-tertiary">Open pipeline</span></div>
   <div className="ap-preview-bars" aria-hidden>{[38,52,44,70,58,84,64].map((h,i)=><i key={i} style={{blockSize:h+'%'}} className={i===5?'is-hot':''}/>)}</div>
   <div className="ap-preview-pills"><span>Site visit</span><span>Negotiation</span></div>
   <input className="ap-preview-input" aria-label="Preview input" defaultValue="Ananya Rao"/>
   <span className="ap-preview-button" aria-hidden>Button style sample</span>
   <p className="text-caption-1-semibold text-text-tertiary">Preview only: nothing here creates or saves a record.</p>
   <p className="text-body-2-regular text-text-tertiary">Change a setting and the whole CRM follows.</p>
  </aside>
 </div>
}
