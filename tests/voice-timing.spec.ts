import {expect,test} from '@playwright/test'
import {addLine,AgentVoice,ReplyClock,replySummary} from '../src/business/voice-timing'

test('reply time runs from the last sound to the first answer',()=>{
 const clock=new ReplyClock()
 clock.spoke(100) // the greeting is not a reply
 clock.heard(0.2,1000);clock.heard(0.001,1500);clock.heard(0.2,1800);clock.heard(0.01,2000)
 clock.spoke(2500)
 clock.spoke(4000) // the agent goes on: nobody spoke in between
 expect(clock.replies).toEqual([700])
 expect(replySummary([900,500,2000])).toEqual({typical:900,slowest:2000})
 expect(replySummary([])).toBeNull()
})

test('parts of one turn become one line and growing text replaces itself',()=>{
 const at=(speaker:'caller'|'agent',text:string,atMs=0)=>({speaker,text,atMs})
 let lines=addLine([],at('agent','Hello.'))
 lines=addLine(lines,at('agent','How can I help?'))
 lines=addLine(lines,at('caller','I need',5))
 lines=addLine(lines,at('caller','I need plywood',9))
 expect(addLine(lines,at('caller','  '))).toEqual([at('agent','Hello. How can I help?'),at('caller','I need plywood',5)])
})

test('the agent is speaking only while it can be heard, not while the line streams silence and blips',()=>{
 const voice=new AgentVoice()
 voice.chunk(true,100,1000);voice.chunk(false,100,1100);voice.chunk(true,100,1300)
 expect(voice.speaking(1350)).toBe(false) // stray blips
 voice.chunk(true,100,2000);voice.chunk(true,100,2100)
 expect([voice.speaking(2150),voice.since]).toEqual([true,2000])
 for(let at=2200;at<2600;at+=100)voice.chunk(false,100,at)
 voice.chunk(true,100,2600) // a pause between words is the same phrase
 expect([voice.speaking(2650),voice.since]).toEqual([true,2000])
 for(let at=2700;at<3600;at+=100)voice.chunk(false,100,at)
 expect(voice.speaking(3600)).toBe(false)
 expect(voice.cut(3600)).toBe(false) // the caller starting to talk then interrupts nobody
 voice.chunk(true,900,4000)
 expect([voice.cut(4100),voice.speaking(4101)]).toEqual([true,false])
})
