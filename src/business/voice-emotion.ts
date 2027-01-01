import type {TestCall} from '../api/voice'

export type MoodPoint=NonNullable<NonNullable<TestCall['metrics']>['emotions']>[number]
export type Emotion=MoodPoint['emotion']
type Reading=Omit<MoodPoint,'previous'|'changed'|'atMs'>

const SENTIMENTS=['positive','neutral','negative','mixed'],LEVELS=['low','medium','high'],CUES=['words','voice','both']
const EMOTIONS=['happy','excited','calm','neutral','interested','confused','hesitant','sad','disappointed','frustrated','angry','anxious','impatient','sarcastic','appreciative','unclear']
/** Below this the model is guessing, and the last mood stands. */
const SURE_ENOUGH=0.6
/** These are easy to hear wrongly in a voice alone, so the voice has to say it twice. */
const NEEDS_WORDS=new Set<Emotion>(['angry','happy','excited'])

/** The model's note, checked. Null when it is not one. */
export function readingOf(args:Record<string,unknown>|undefined):Reading|null{
 const pick=<T extends string>(value:unknown,allowed:string[],otherwise:T)=>allowed.includes(value as string)?value as T:otherwise
 if(!args||!EMOTIONS.includes(args.emotion as string))return null
 return {
  emotion:args.emotion as Emotion,
  sentiment:pick(args.sentiment,SENTIMENTS,'neutral'),
  intensity:pick(args.intensity,LEVELS,'low'),
  confidence:Math.min(1,Math.max(0,Number(args.confidence)||0)),
  interest:pick(args.interest,[...LEVELS,'unknown'],'unknown'),
  cue:pick(args.cue,CUES,'words'),
  reason:String(args.reason??'').slice(0,200),
 }
}

/** Follows the caller's mood through a call without jumping at every word. */
export class MoodTrack{
 readonly points:MoodPoint[]=[]
 private doubted:Emotion|null=null
 /** Adds a note; returns it when it was taken. `words`: how many words the caller said since the last note, 0 when unknown. */
 add(reading:Reading,atMs:number,words:number):MoodPoint|null{
  const last=this.points.at(-1)
  const emotion=reading.emotion
  const differs=emotion!==last?.emotion
  if(last&&differs){
   // "Okay" or "haan" tells nothing new about how someone feels.
   if(emotion==='unclear'||reading.confidence<SURE_ENOUGH||words>0&&words<=2)return null
   const weak=reading.intensity==='low'||reading.cue==='voice'&&NEEDS_WORDS.has(emotion)
   if(weak&&this.doubted!==emotion){this.doubted=emotion;return null}
  }
  this.doubted=null
  const point={...reading,atMs,emotion:emotion==='unclear'?'neutral':emotion,previous:last?.emotion??null,changed:Boolean(last)&&differs}
  if(this.points.length<200)this.points.push(point)
  return point
 }
}

/** What the notes of one call add up to. Worked out from them alone, so nothing is invented. */
export function journey(points:MoodPoint[]){
 if(!points.length)return null
 const count=new Map<Emotion,number>()
 for(const p of points)count.set(p.emotion,(count.get(p.emotion)??0)+1)
 const has=(s:MoodPoint['sentiment'])=>points.filter(p=>p.sentiment===s).length
 const positive=has('positive'),negative=has('negative')
 const overall:MoodPoint['sentiment']=has('mixed')||positive&&negative?'mixed':positive>points.length/2?'positive':negative>points.length/2?'negative':'neutral'
 const strongest=(s:MoodPoint['sentiment'])=>points.filter(p=>p.sentiment===s).sort((a,b)=>LEVELS.indexOf(b.intensity)-LEVELS.indexOf(a.intensity)||b.confidence-a.confidence)[0]??null
 const steps=points.filter((p,i)=>p.emotion!==points[i-1]?.emotion)
 return {
  overall,dominant:[...count].sort((a,b)=>b[1]-a[1])[0][0],steps,start:points[0].emotion,end:points[points.length-1].emotion,changes:steps.length-1,
  mostNegative:strongest('negative'),mostPositive:strongest('positive'),
  interest:[...points].reverse().find(p=>p.interest!=='unknown')?.interest??'unknown',
 }
}
