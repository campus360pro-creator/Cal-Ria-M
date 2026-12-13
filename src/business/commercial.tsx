'use client'
import {useState} from 'react'
import {useCRM} from '../crm'
import {BillingQueryProvider,useBillingPreview,useBillingUsage} from './billing-queries'
import {useBusiness} from './model'
import {inr} from './quote-document'
import {Feedback,Heading,Section,useFeedback} from './ui'

export function Commercial(){
 return <BillingQueryProvider><CommercialWorkspace/></BillingQueryProvider>
}

function CommercialWorkspace(){
 const {data,scope,role,notify}=useBusiness(),patch=useCRM(s=>s.patch),feedback=useFeedback()
 const config=(data.extra.commercial??{}) as {trialDays?:number;monthlyInr?:number;plan?:string;customerCategory?:string;onboarding?:number;discount?:number;referral?:string}
 const usage=useBillingUsage(scope,data)
 const previewPlan=useBillingPreview(scope,data)
 const [pending,setPending]=useState('')
 return <div className="business-page"><Heading title="Subscription and usage" description="Configure illustrative commercial terms and review simulated consumption."/><div className="quote-overview"><Section title="Commercial configuration"><form className="business-form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void feedback.run(async()=>{const plan=String(f.get('plan'));await previewPlan(plan);const values={plan,trialDays:Number(f.get('trial')),monthlyInr:Number(f.get('monthly')),customerCategory:String(f.get('category')),onboarding:Number(f.get('onboarding')),discount:Number(f.get('discount')),referral:String(f.get('referral'))};if(!pending){setPending(`${plan} · ${values.trialDays} day trial · ${inr(values.monthlyInr)} per month`);return}patch(d=>({...d,extra:{...d.extra,commercial:values}}));setPending('');notify('Illustrative plan saved')})}} onChange={()=>setPending('')}><div className="form-grid"><label>Plan<select name="plan" defaultValue={config.plan??'Starter'}>{['Starter','Professional','Business','Enterprise'].map(p=><option key={p}>{p}</option>)}</select></label><label>Customer category<input name="category" defaultValue={config.customerCategory??'Early Access'}/></label><label>Trial days<input name="trial" type="number" min="0" defaultValue={config.trialDays??60}/></label><label>Monthly subscription (INR)<input name="monthly" type="number" min="0" defaultValue={config.monthlyInr??0}/></label><label>Onboarding fee<input name="onboarding" type="number" min="0" defaultValue={config.onboarding??0}/></label><label>Discount %<input name="discount" type="number" min="0" max="100" defaultValue={config.discount??0}/></label></div><label>Referral attribution<input name="referral" defaultValue={config.referral??''}/></label>{pending&&<p className="business-warning">{pending}</p>}<Feedback {...feedback}/><button className="button primary" disabled={!['Owner','Admin','Super Admin'].includes(role)||feedback.busy}>{pending?'Save illustrative plan':'Preview plan change'}</button></form></Section><Section title="Metered usage">{usage.map(u=><article className="business-list-row" key={u.metric}><strong>{u.metric}</strong><span>{u.quantity} {u.unit}</span></article>)}</Section></div></div>
}
