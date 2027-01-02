import {expect,test} from '@playwright/test'
import {Goodbye,FAREWELL} from '../src/business/voice-goodbye'
import {asSpoken,isHindi,LanguageCheck} from '../src/business/voice-language'
import {journey,MoodTrack,readingOf} from '../src/business/voice-emotion'
import {addUsage,costUsd,noUsage} from '../src/business/voice-usage'
import {addLine,AgentVoice,ReplyClock,replySummary,CallerVoice} from '../src/business/voice-timing'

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

test('pieces of a turn are joined as they come, and late words of the caller go before the answer they got',()=>{
 const at=(speaker:'caller'|'agent',text:string,atMs=0)=>({speaker,text,atMs})
 let lines=addLine([],at('agent','నమ'))
 lines=addLine(lines,at('agent','స్తే!'),true)
 lines=addLine(lines,at('agent','How can I help?')) // a new turn
 lines=addLine(lines,at('caller',' I need',5))
 lines=addLine(lines,at('agent','Sure,',9))
 lines=addLine(lines,at('caller',' plywood',12),true)
 lines=addLine(lines,at('agent',' which size?',14),true)
 expect(lines).toEqual([at('agent','నమస్తే!'),at('agent','How can I help?'),at('caller','I need plywood',5),at('agent','Sure, which size?',9)])
 expect(addLine([],at('caller','  '))).toEqual([])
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

test('a goodbye or a request to cut ends the call without asking, a thanks only marks that the caller may be leaving',()=>{
 const says=(text:string)=>{const g=new Goodbye();g.heard(text);g.answered();return g.closing?'end':g.leaving?'leaving':'on'}
 for(const text of ['ఓకే అండి, బాయ్.','Okay, bye.','ठीक है, कल कट कर दो।','Please cut the call.','కాల్ కట్ చేయండి.','That is all, thank you, bye','फोन रख दीजिए'])expect(says(text),text).toBe('end')
 for(const text of ['Okay, thank you.','ఓకే అండి, థాంక్యూ.'])expect(says(text),text).toBe('leaving')
 for(const text of ['कॉल कट मत करो','Is there a price cut on this plot?','నాకు శంకర్ పల్లిలో కావాలండి.','Yes','ठीक है'])expect(says(text),text).toBe('on')
})

test('a reply is checked against the language the caller spoke, also for a short yes and Hindi in Telugu letters',()=>{
 const check=new LanguageCheck()
 check.said('నమస్తే అండి! ప్లాట్ కోసం చూస్తున్నారా అండి?');check.next() // the greeting
 check.heard('ఎస్.');check.said('It was lovely talking to you.')
 expect(check.verdict(true)).toBe('wrong')
 check.next()
 check.heard('మరి క్యా హై వో ప్లాట్ మే?');check.said('అక్కడ క్లబ్ హౌస్, స్విమ్మింగ్ పూల్ ఉంటాయి.')
 expect([check.verdict(),check.caller]).toEqual(['wrong','Hindi'])
 check.next()
 check.heard('ఓకే అండి, బాయ్.');check.said('सरे जी, फिर मिलते हैं।')
 expect([check.verdict(true),check.caller]).toEqual(['wrong','Telugu'])
})

const note=(emotion:string,extra:object={})=>readingOf({emotion,sentiment:'negative',intensity:'high',confidence:0.9,interest:'medium',cue:'both',reason:'r',...extra})!

test('the mood follows real changes, not every word, and anger is not taken from a voice alone at once',()=>{
 const track=new MoodTrack()
 expect(track.add(note('neutral',{sentiment:'neutral'}),1,6)?.changed).toBe(false)
 expect(track.add(note('angry'),2,1)).toBeNull() // "haan"
 expect(track.add(note('angry',{confidence:0.4}),3,6)).toBeNull()
 expect(track.add(note('unclear'),4,6)).toBeNull()
 expect(track.add(note('angry',{cue:'voice'}),5,6)).toBeNull() // loud once
 expect(track.add(note('angry',{cue:'voice'}),6,6)).toMatchObject({emotion:'angry',previous:'neutral',changed:true})
 expect(track.add(note('appreciative',{sentiment:'positive',interest:'unknown'}),7,8)?.previous).toBe('angry')
 expect(journey(track.points)).toMatchObject({overall:'mixed',start:'neutral',end:'appreciative',changes:2,interest:'medium',mostNegative:{atMs:6},mostPositive:{atMs:7}})
 expect(readingOf({emotion:'bored'})).toBeNull()
 expect(journey([])).toBeNull()
})

test('a Hindi answer stands when the caller\'s sentence has a Hindi word, whatever letters the rest came in',()=>{
 const check=new LanguageCheck()
 check.heard('మెట్రో ఫెసిలిటీ భీ చాహియే క్యా మిలేగి యహాం పర్ ఏమిటండి మరి ఇక్కడ దగ్గర ఉందా లేదా చెప్పండి');check.said('जी हाँ, पास में मेट्रो की सुविधा है।')
 expect(check.verdict(true)).toBe('right')
})

test('a bare okay in Telugu letters does not throw away a Telugu answer after an English sentence',()=>{
 const check=new LanguageCheck()
 check.heard('I want a plot within one and a half crore.');check.said('Sure, we have two good options for you.')
 expect(check.verdict(true)).toBe('right');check.next()
 check.heard('ఓకే.');check.said('ఈ ఆప్షన్స్ చూడాలనుకుంటున్నారా అండి?')
 expect(check.verdict(true)).toBe('right')
})

test('the agent\'s own goodbye is known, and ordinary sentences are not',()=>{
 for(const line of ['Have a great rest of your day, and our team will be in touch soon!','All right, see you tomorrow!','సరేనండి, ఉంటానండి, బాయ్!','जी, फिर मिलते हैं।'])expect(FAREWELL.test(line),line).toBe(true)
 for(const line of ['We take care of the loan paperwork for free.','Shall I tell you about the sizes?','మీకు ఎంత సైజు కావాలో చెప్తారా?','विज़िट सुबह दस बजे से होती है।'])expect(FAREWELL.test(line),line).toBe(false)
})

test('a caller who asks for another language may be answered in it',()=>{
 const check=new LanguageCheck()
 check.heard('Can you please speak in Hindi now?');check.said('जी बिल्कुल, अब मैं हिन्दी में बात करती हूँ।')
 expect(check.verdict(true)).toBe('right')
})

test('the estimated cost counts cached tokens at their own price',()=>{
 const usage=noUsage()
 addUsage(usage,{promptTokensDetails:[{modality:'TEXT',tokenCount:1_000_000},{modality:'AUDIO',tokenCount:1_000_000}],cacheTokensDetails:[{modality:'TEXT',tokenCount:500_000}],responseTokensDetails:[{modality:'AUDIO',tokenCount:100_000}]})
 expect(costUsd(usage)).toBeCloseTo(0.375+3+0.01875+1.2,5)
})

test('Hindi written in Telugu letters is known as Hindi and shown in Hindi letters, and Telugu is left alone',()=>{
 expect(asSpoken('కబ్ కబ్ ఆ సక్తి హూ ప్లాట్ దేఖ్నే కే లియే?')).toBe('कब् कब् आ सक्ति हू प्लाट् देख्ने के लिये?')
 expect(isHindi('ఆప్ ఆప్కి సర్వీసెస్ సై సైచ్ రెహతా కైసే?')).toBe(true)
 for(const telugu of ['నా బడ్జెట్ వచ్చేసి ఒక కోటి నుంచి కోటిన్నర వరకు ఉండొచ్చండి.','దేడ్ లాక్ అంటే ఎంత అండి?','మీ దగ్గర ఏం ఆప్షన్స్ ఉన్నాయి?','అరే, మనం తో ఐదు జనే ఉన్నాం నా.'])expect(asSpoken(telugu)).toBe(telugu)
 const check=new LanguageCheck()
 check.heard('కబ్ కబ్ ఆ సక్తి హూ ప్లాట్ దేఖ్నే కే లియే?');check.said('మీరు వారంలో ఏ రోజైనా రావచ్చు అండి.')
 expect([check.verdict(),check.caller]).toEqual(['wrong','Hindi'])
})

test('soft speech stops the agent in a quiet room, but not steady noise, a click or its own echo',()=>{
 const run=(voice:CallerVoice,level:number,ms:number,agent:boolean)=>{let stopped=false;for(let t=0;t<ms;t+=40)stopped=voice.hears(level,40,t,agent)||stopped;return stopped}
 const quiet=new CallerVoice()
 run(quiet,0.002,1000,false)
 expect(run(quiet,0.018,400,true)).toBe(true)
 const click=new CallerVoice()
 expect(run(click,0.2,80,true)).toBe(false)
 const fan=new CallerVoice()
 run(fan,0.009,4000,false)
 expect(run(fan,0.011,2000,true)).toBe(false)
 expect(run(fan,0.05,400,true)).toBe(true)
 const echo=new CallerVoice()
 expect(run(echo,0.01,3000,true)).toBe(false)
 expect(run(echo,0.02,1000,true)).toBe(false)
 const fooled=new CallerVoice()
 fooled.falseAlarm();fooled.falseAlarm()
 expect(run(fooled,0.018,1000,true)).toBe(false)
 expect(run(fooled,0.05,400,true)).toBe(true)
})

test('Hindi typed in English letters is answered in Hindi, not dropped as English',()=>{
 const check=new LanguageCheck()
 check.heard('Cost kitna hai wo area ka?')
 expect(check.caller).toBe('Hindi')
 check.said('टू बी एच के बासठ लाख से शुरू होता है जी, कार पार्किंग के साथ।')
 expect(check.verdict(true)).toBe('right')
 const english=new LanguageCheck()
 english.heard('What is the price of the plot at Kokapet?')
 expect(english.caller).toBe('English')
})
