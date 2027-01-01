import {RiEmotion2Line,RiEmotionHappyLine,RiEmotionLine,RiEmotionNormalLine,RiEmotionSadLine,RiEmotionUnhappyLine,RiQuestionLine} from '@remixicon/react'
import {journey,type Emotion,type MoodPoint} from './voice-emotion'

const happy=RiEmotionHappyLine,normal=RiEmotionNormalLine,unhappy=RiEmotionUnhappyLine,sad=RiEmotionSadLine
const LOOK:Record<Emotion,{color:string;icon:typeof happy}>={
 happy:{color:'#1a9d55',icon:happy},excited:{color:'#e8890c',icon:RiEmotion2Line},calm:{color:'#2f7bd9',icon:RiEmotionLine},
 neutral:{color:'#8a8f98',icon:normal},interested:{color:'#0f9d9d',icon:RiEmotionLine},confused:{color:'#8b5cf6',icon:RiQuestionLine},
 hesitant:{color:'#c9a400',icon:normal},sad:{color:'#5aa9e6',icon:sad},disappointed:{color:'#5aa9e6',icon:sad},
 frustrated:{color:'#e8590c',icon:unhappy},angry:{color:'#d92d20',icon:unhappy},anxious:{color:'#8b5cf6',icon:sad},
 impatient:{color:'#c2570c',icon:unhappy},sarcastic:{color:'#8a8f98',icon:normal},appreciative:{color:'#1a9d55',icon:happy},unclear:{color:'#8a8f98',icon:normal},
}
export const word=(text:string)=>text[0].toUpperCase()+text.slice(1)
const clock=(ms:number)=>`${Math.floor(ms/60_000)}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}`

function Badge({emotion}:{emotion:Emotion}){
 const {color,icon:Icon}=LOOK[emotion]
 return <span className="va-mood" style={{borderColor:color}}><Icon size={16} style={{color}} aria-hidden/>{word(emotion)}</span>
}

/** The caller's mood while the call runs. */
export function LiveMood({mood}:{mood:MoodPoint|null}){
 return <div className="cd-card" role="status" aria-label="Caller's mood">
  <small>Caller&apos;s mood (AI estimate)</small>
  {mood?<><Badge emotion={mood.emotion}/><dl className="va-facts">
   <dt>Sentiment</dt><dd>{word(mood.sentiment)}</dd><dt>Intensity</dt><dd>{word(mood.intensity)}</dd><dt>Interest</dt><dd>{word(mood.interest)}</dd><dt>Reason</dt><dd>{mood.reason}</dd>
  </dl></>:<p>Listening. It appears after you say something.</p>}
 </div>
}

/** The emotional side of one saved call. */
export function MoodReview({points}:{points:MoodPoint[]}){
 const j=journey(points)
 if(!j)return null
 const moment=(p:MoodPoint|null)=>p?`${clock(p.atMs)} · ${word(p.emotion)}: ${p.reason}`:'None noted'
 return <section className="cp-card" aria-labelledby="va-mood"><h2 id="va-mood">Caller&apos;s mood</h2>
  <p className="muted">Estimated by AI from the words and the voice. It can be wrong.</p>
  <ol className="va-steps" aria-label="Emotional journey">{j.steps.map((p,i)=><li key={i}><Badge emotion={p.emotion}/><small>{clock(p.atMs)}</small></li>)}</ol>
  <dl className="va-facts">
   <dt>Overall sentiment</dt><dd>{word(j.overall)}</dd><dt>Main emotion</dt><dd>{word(j.dominant)}</dd><dt>Started</dt><dd>{word(j.start)}</dd><dt>Ended</dt><dd>{word(j.end)}</dd>
   <dt>Changes</dt><dd>{j.changes}</dd><dt>Interest</dt><dd>{word(j.interest)}</dd><dt>Most negative</dt><dd>{moment(j.mostNegative)}</dd><dt>Most positive</dt><dd>{moment(j.mostPositive)}</dd>
  </dl>
 </section>
}
