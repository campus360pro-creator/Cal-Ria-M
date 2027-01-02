'use client'
import {useState} from 'react'
import {RiAddLine,RiDeleteBinLine} from '@remixicon/react'
import {Button} from '@/components/base/buttons/button'
import {Input} from '@/components/base/input/input'
import {NumberField} from '@/components/base/number-field/number-field'
import {Select,SelectItem} from '@/components/base/select/select'
import type {Voice,VoiceLanguage,VoiceProfile} from '../api/voice'
import {Feedback,Section,useFeedback} from './ui'

export const LANGUAGES:VoiceLanguage[]=['Telugu','Hindi','English']
const MAX_QUESTIONS=12

/** Who the calling agent is, what a call is for and what it must follow. */
export function SetupTab({voice,saved,notify}:{voice:Voice;saved:VoiceProfile;notify:(text:string)=>void}){
 const feedback=useFeedback(),[p,setP]=useState(saved)
 const set=(patch:Partial<VoiceProfile>)=>setP(old=>({...old,...patch}))
 const area=(label:string,key:'about'|'goal'|'rules'|'handover',rows:number,maxLength:number,placeholder:string)=><label>{label}<textarea rows={rows} maxLength={maxLength} disabled={!voice.canSetUp} placeholder={placeholder} value={p[key]} onChange={e=>set({[key]:e.target.value})}/></label>
 const save=()=>feedback.run(async()=>{
  await voice.saveProfile({...p,questions:p.questions.map(q=>q.trim()).filter(Boolean),configured:true})
  notify('Saved. The agent uses it from the next call.')
 })
 return <div className="flex flex-col gap-4">
  <Feedback {...feedback}/>
  {!voice.canSetUp&&<p className="business-warning" role="note">Only an owner or administrator can change the setup.</p>}
  <Section title="Who is calling"><div className="business-form">
   <div className="form-grid"><Input label="Agent name" isDisabled={!voice.canSetUp} maxLength={40} value={p.agentName} onChange={agentName=>set({agentName})}/><Input label="Business name" isDisabled={!voice.canSetUp} maxLength={120} placeholder={voice.unitName} value={p.businessName} onChange={businessName=>set({businessName})}/></div>
   {area('What your business does','about',3,1000,'For example: We supply plywood, laminates and hardware to homes and contractors in Hyderabad.')}
  </div></Section>
  <Section title="The call" sub="The agent answers the caller first, then asks these one at a time."><div className="business-form">
   {area('What a call should achieve','goal',2,1000,'For example: find out what they need and fix a time for a site visit')}
   {p.questions.map((q,i)=><div key={i} className="flex items-end gap-2"><div className="flex-1"><Input label={`Question ${i+1}`} isDisabled={!voice.canSetUp} maxLength={200} value={q} onChange={value=>set({questions:p.questions.map((x,j)=>j===i?value:x)})}/></div>{voice.canSetUp&&<Button size="small" variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Remove question ${i+1}`} onClick={()=>set({questions:p.questions.filter((_,j)=>j!==i)})}/>}</div>)}
   {voice.canSetUp&&p.questions.length<MAX_QUESTIONS&&<div><Button size="small" variant="secondary" leadingIcon={RiAddLine} onClick={()=>set({questions:[...p.questions,'']})}>Add question</Button></div>}
   {area('Rules the agent must follow','rules',4,3000,'For example: never promise a discount; always mention that prices exclude GST')}
   {area('When it cannot help','handover',2,500,'For example: offer a call back from the team before 7 pm')}
  </div></Section>
  <Section title="Language and greeting" sub="The agent follows the caller if they switch language. {agent} and {business} are filled in for you."><div className="business-form">
   <div className="form-grid"><Select label="Usual starting language" isDisabled={!voice.canSetUp} value={p.startLanguage} onChange={key=>set({startLanguage:key as VoiceLanguage})}>{LANGUAGES.map(l=><SelectItem key={l} id={l}>{l}</SelectItem>)}</Select><NumberField label="End a call after (minutes, optional)" isDisabled={!voice.canSetUp} minValue={1} maxValue={55} value={p.maxMinutes||NaN} onChange={value=>set({maxMinutes:Number.isFinite(value)?Math.round(value):0})}/></div>
   {LANGUAGES.map(l=><label key={l}>{l} greeting<textarea rows={2} maxLength={400} lang={{Telugu:'te',Hindi:'hi',English:'en'}[l]} disabled={!voice.canSetUp} value={p.greetings[l]} onChange={e=>set({greetings:{...p.greetings,[l]:e.target.value}})}/></label>)}
   <p className="muted">Leave the minutes empty and a call stays open while the conversation goes on, up to about an hour.</p>
   <p className="muted">A caller who asks whether they are talking to a person is always told it is an AI assistant.</p>
  </div></Section>
  {voice.canSetUp&&<div><Button disabled={feedback.busy||!p.agentName.trim()||LANGUAGES.some(l=>!p.greetings[l].trim())} onClick={()=>void save()}>Save setup</Button></div>}
 </div>
}
