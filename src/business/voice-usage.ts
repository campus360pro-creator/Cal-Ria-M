import type {TestCall} from '../api/voice'

export type Usage=NonNullable<NonNullable<TestCall['metrics']>['usage']>
export const noUsage=():Usage=>({textIn:0,audioIn:0,cachedTextIn:0,cachedAudioIn:0,textOut:0,audioOut:0})

type Count={modality?:string;tokenCount?:number}
export type UsageMetadata={promptTokensDetails?:Count[];cacheTokensDetails?:Count[];responseTokensDetails?:Count[];thoughtsTokenCount?:number}
const of=(list:Count[]|undefined,modality:string)=>list?.filter(c=>c.modality===modality).reduce((n,c)=>n+(c.tokenCount??0),0)??0

/** Adds what the service reported for one reply. */
export function addUsage(total:Usage,m:UsageMetadata){
 total.textIn+=of(m.promptTokensDetails,'TEXT');total.audioIn+=of(m.promptTokensDetails,'AUDIO')
 total.cachedTextIn+=of(m.cacheTokensDetails,'TEXT');total.cachedAudioIn+=of(m.cacheTokensDetails,'AUDIO')
 total.textOut+=of(m.responseTokensDetails,'TEXT')+(m.thoughtsTokenCount??0);total.audioOut+=of(m.responseTokensDetails,'AUDIO')
}

/** Google's list prices for gemini-live-1, dollars for a million tokens (December 2026). An estimate, not the bill. */
export const costUsd=(u:Usage)=>((u.textIn-u.cachedTextIn)*0.75+(u.audioIn-u.cachedAudioIn)*3+u.cachedTextIn*0.0375+u.cachedAudioIn*0.15+u.textOut*4.5+u.audioOut*12)/1e6
