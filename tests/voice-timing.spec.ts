import {expect,test} from '@playwright/test'
import {addLine,ReplyClock,replySummary} from '../src/business/voice-timing'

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
