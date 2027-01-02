import {createServer,type Server} from 'node:http'
import {writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import {expect as base,test,type Page,type WebSocketRoute} from '@playwright/test'

// The calling agent against a running backend whose GEMINI_LIVE_URL is http://127.0.0.1:4299 (the stand-in below).
// Never point this at a shared database. What it proves is our side: the real service's speed and answers need a real call.
/** The database is hosted, so answers take longer than the default wait. */
const expect=base.configure({timeout:20_000})
const email=process.env.CRM_LIVE_EMAIL,password=process.env.CRM_LIVE_PASSWORD
test.skip(!email||!password,'needs a live test workspace')

const RATE=16_000,SPEAKS=24_000,REPLY_AFTER=600,SPEECH=1_200,PAUSE=4_000
const tone=(ms:number,loud:(t:number)=>number,rate=RATE)=>{const b=Buffer.alloc(rate*ms/1000*2);for(let i=0;i<b.length/2;i++){const t=i/rate;b.writeInt16LE(Math.round(32767*loud(t)*[1,2,3,4,5].reduce((n,k)=>n+Math.sin(2*Math.PI*140*k*t)/k,0)/2.3),i*2)}return b}
/** The fake microphone: syllable-like sound, then a pause, over and over. */
const wav=join(tmpdir(),'crm-voice-test.wav')
{
 const pcm=Buffer.concat([Buffer.alloc(RATE*2),tone(SPEECH,t=>0.55*Math.abs(Math.sin(2*Math.PI*2.5*t))),Buffer.alloc(RATE*PAUSE/1000*2)]),head=Buffer.alloc(44)
 head.write('RIFF',0);head.writeUInt32LE(36+pcm.length,4);head.write('WAVEfmt ',8);head.writeUInt32LE(16,16);head.writeUInt16LE(1,20);head.writeUInt16LE(1,22);head.writeUInt32LE(RATE,24);head.writeUInt32LE(RATE*2,28);head.writeUInt16LE(2,32);head.writeUInt16LE(16,34);head.write('data',36);head.writeUInt32LE(pcm.length,40)
 writeFileSync(wav,Buffer.concat([head,pcm]))
}
test.use({permissions:['microphone'],launchOptions:{executablePath:process.env.CRM_CHROME_PATH,args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+wav]}})

type Asked={bidiGenerateContentSetup:{systemInstruction:{parts:{text:string}[]};generationConfig:{speechConfig:{languageCode:string}}}}
let server:Server,asked:Asked|null=null
test.beforeAll(async()=>{
 server=createServer((req,res)=>{let body='';req.on('data',part=>{body+=part});req.on('end',()=>{asked=JSON.parse(body) as Asked;res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({name:'auth_tokens/once'}))})})
 await new Promise<void>(done=>server.listen(4299,'127.0.0.1',done))
})
test.afterAll(()=>{server.close()})

type Message={setup?:{model:string};clientContent?:object;toolResponse?:object;realtimeInput?:{audio?:{data:string}}}
const GREETING='Hello! I am the AI assistant.'
/** Follows the service's message types: answers REPLY_AFTER ms after the caller's last sound, and stops when spoken over. */
/** `deaf`: the service hears the sound but no words in it, as with noise in the room. */
async function standIn(page:Page,replyMs:number,deaf=false){
 const seen:{model?:string;socket?:WebSocketRoute;answers:number;cut:number;keptOpen:number;heardAt:number;phone:string;notes:string}={answers:0,cut:0,keptOpen:0,heardAt:0,phone:'',notes:''}
 await page.routeWebSocket(/BidiGenerateContentConstrained/,ws=>{
  seen.socket=ws
  let lastSound=0,speakingUntil=0,waiting=false
  // Google sends its JSON in binary frames.
  const send=(message:object)=>ws.send(Buffer.from(JSON.stringify(message)))
  const say=(text:string,ms:number)=>{
   const half=Math.ceil(text.length/2)
   send({serverContent:{outputTranscription:{text:text.slice(0,half)}}})
   // Faster than it is spoken, in small pieces.
   const audio=tone(ms,()=>0.3,SPEAKS)
   for(let i=0;i<audio.length;i+=9_600)send({serverContent:{modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:audio.subarray(i,i+9_600).toString('base64')}}]}}})
   send({serverContent:{outputTranscription:{text:text.slice(half)}}})
   speakingUntil=Date.now()+ms
  }
  ws.onMessage(raw=>{
   const m=JSON.parse(String(raw)) as Message
   if(m.setup){seen.model=m.setup.model;send({setupComplete:{}});return}
   if(m.clientContent){seen.notes+=JSON.stringify(m.clientContent);say(GREETING,400);send({serverContent:{turnComplete:true}});return}
   if(m.toolResponse){if(JSON.stringify(m.toolResponse).includes('check_phone'))seen.phone=JSON.stringify(m.toolResponse);if(JSON.stringify(m.toolResponse).includes('end_call'))seen.keptOpen++;return}
   if(!m.realtimeInput?.audio)return
   const pcm=Buffer.from(m.realtimeInput.audio.data,'base64');let sum=0
   for(let i=0;i<pcm.length;i+=2)sum+=(pcm.readInt16LE(i)/32768)**2
   if(Math.sqrt(sum/(pcm.length/2))<0.02)return
   lastSound=seen.heardAt=Date.now()
   if(Date.now()<speakingUntil){speakingUntil=0;seen.cut++;send({serverContent:{interrupted:true}})}
   if(waiting||deaf)return
   waiting=true
   const answer=()=>{
    const quiet=Date.now()-lastSound
    if(quiet<REPLY_AFTER){setTimeout(answer,REPLY_AFTER-quiet);return}
    waiting=false
    say('Yes. Delivery to Warangal is free on every order.',replyMs)
    // What the caller said comes late, after the answer has begun.
    send({serverContent:{inputTranscription:{text:' Do you deliver'}}})
    send({serverContent:{inputTranscription:{text:' to Warangal?'}}})
    // The silent note of the caller's mood.
    send({toolCall:{functionCalls:[{id:'m'+seen.answers,name:'note_mood',args:{emotion:'interested',sentiment:'positive',intensity:'medium',confidence:0.9,interest:'high',cue:'words',reason:'Asked about delivery'}}]}})
    send({serverContent:{turnComplete:true}})
    // The caller gave a made-up number.
    if(!seen.answers)send({toolCall:{functionCalls:[{id:'p1',name:'check_phone',args:{number:'12345678'}}]}})
    seen.answers++
   }
   setTimeout(answer,REPLY_AFTER)
  })
 })
 return seen
}

const headers={'x-requested-with':'voice-ai'}
async function signIn(page:Page){
 await page.goto('/')
 expect((await page.request.post('/api/v1/auth/login',{data:{email,password},headers})).ok()).toBe(true)
 const unit=await (await page.request.post('/api/v1/business-units',{data:{industry:'general',name:Math.random().toString(36).slice(2,8)+' voice'},headers})).json() as {id:string}
 const me=await (await page.request.get('/api/v1/me')).json() as {org:{id:string}}
 await page.evaluate(([org,id])=>localStorage.setItem('cal-ria-live-unit:'+org,id),[me.org.id,unit.id])
 await page.goto('/#voice')
 await page.reload()
 await expect(page.getByRole('heading',{name:'Calling agent'})).toBeVisible()
}
const tab=(page:Page,name:string)=>page.getByRole('tab',{name}).or(page.getByRole('button',{name,exact:true})).first().click()
const shot=(page:Page,name:string)=>process.env.CRM_VOICE_SCREENSHOTS?page.screenshot({path:join(process.env.CRM_VOICE_SCREENSHOTS,name+'.png'),fullPage:true}):undefined

test('teach the agent, talk to it, see the reply time and fill the gap',async({page})=>{
 test.setTimeout(150_000)
 const engine=await standIn(page,900)
 await signIn(page)
 await tab(page,'Setup')
 await page.getByLabel('Business name').fill('Sri Test Ply')
 await page.getByLabel('What your business does').fill('We sell plywood.')
 await shot(page,'setup')
 await page.getByRole('button',{name:'Save setup'}).click()
 await expect(page.getByText('Saved. The agent uses it from the next call.').first()).toBeVisible()
 await tab(page,'Context')
 await page.getByLabel('Knowledge file').setInputFiles({name:'shop_timings.csv',mimeType:'text/csv',buffer:Buffer.from('Day,Open\nMonday to Saturday,9 am to 7 pm\n')})
 await expect(page.getByLabel('Title')).toHaveValue('shop timings')
 await page.getByRole('button',{name:'Save',exact:true}).click()
 await expect(page.getByText('shop timings').first()).toBeVisible()
 await shot(page,'knowledge')
 await page.getByRole('button',{name:'Add a property site'}).click()
 await page.getByLabel('Site name').fill('Green Acres')
 await page.getByLabel('Location',{exact:true}).fill('Shamshabad')
 await page.getByLabel('Price').fill('Rs 20,000 a square yard')
 await page.getByRole('button',{name:'Check the text'}).click()
 await expect(page.getByLabel('What the agent should know')).toHaveValue(/PROPERTY SITE: Green Acres\. Location: Shamshabad\./)
 await page.getByRole('button',{name:'Save',exact:true}).click()
 await expect(page.getByText('Property: Green Acres').first()).toBeVisible()
 await tab(page,'Test call')
 await page.getByRole('button',{name:'Telugu',exact:true}).click()
 await page.getByText('Privacy: what happens to your voice and words').click()
 await expect(page.getByText('Every call is recorded, and the recording is kept')).toBeVisible()
 await shot(page,'consent')
 expect((await new AxeBuilder({page}).analyze()).violations.map(v=>v.id+' '+v.nodes[0].target)).toEqual([])
 await page.getByRole('button',{name:/^Talk to/}).click()
 await expect(page.getByText('Do you deliver to Warangal?').first()).toBeVisible()
 expect(engine.model).toBe('models/gemini-live-1')
 const setup=asked!.bidiGenerateContentSetup,told=setup.systemInstruction.parts[0].text
 expect(setup.generationConfig.speechConfig.languageCode).toBe('en-IN')
 for(const part of ['Sri Test Ply','We sell plywood.','9 am to 7 pm','The greeting is in Telugu'])expect(told).toContain(part)
 await expect.poll(()=>engine.answers).toBeGreaterThanOrEqual(2)
 await expect.poll(()=>engine.phone).toContain('invalid')
 // The mood is not shown while the call runs, and the silent note did not hang anything up.
 await expect(page.getByRole('status',{name:"Caller's mood"})).toHaveCount(0)
 await page.waitForTimeout(500)
 await shot(page,'call')
 await page.getByRole('button',{name:'End call'}).click()
 await expect(page.getByRole('heading',{name:/^Telugu test/})).toBeVisible()
 const saved=(await (await page.request.get(`/api/v1/business-units/${await page.evaluate(()=>Object.entries(localStorage).find(([k])=>k.startsWith('cal-ria-live-unit:'))?.[1])}/voice/test-calls`)).json() as {items:{metrics:{replyMs:number[]};transcript:unknown[]}[]}).items[0]
 // The stand-in answers 600 ms after the last sound; what we measure may add the browser's own delay but must not lose or invent time.
 console.log('measured reply times',saved.metrics.replyMs)
 expect((saved.transcript as {speaker:string;text:string}[]).slice(0,3).map(l=>[l.speaker,l.text])).toEqual([['agent',GREETING],['caller','Do you deliver to Warangal?'],['agent','Yes. Delivery to Warangal is free on every order.']])
 expect(saved.metrics.replyMs.length).toBeGreaterThanOrEqual(2)
 for(const ms of saved.metrics.replyMs){expect(ms).toBeGreaterThan(450);expect(ms).toBeLessThan(1000)}
 // Both voices are in the recording: the agent's steady tone and the caller's syllables from the fake microphone.
 const player=page.getByLabel('Recording of this call')
 await expect(player).toBeVisible()
 const audio=await player.evaluate(async(el:HTMLAudioElement)=>{
  const context=new AudioContext(),decoded=await context.decodeAudioData(await (await fetch(el.src)).arrayBuffer()),data=decoded.getChannelData(0),step=Math.floor(decoded.sampleRate/10)
  let loud=0
  for(let i=0;i+step<=data.length;i+=step)if(Math.sqrt(data.slice(i,i+step).reduce((n,x)=>n+x*x,0)/step)>0.05)loud++
  await context.close()
  return {seconds:decoded.duration,loudSeconds:loud/10}
 })
 console.log('recording',audio)
 expect(audio.seconds).toBeGreaterThan(8)
 expect(audio.loudSeconds).toBeGreaterThan(3)
 await expect.poll(()=>player.evaluate((el:HTMLAudioElement)=>Number.isFinite(el.duration))).toBe(true)
 await expect(page.getByRole('heading',{name:"Caller's mood"})).toHaveCount(0)
 await expect(page.getByText('Not a valid number')).toBeVisible()
 // Deleting asks first, removes the sound and keeps the conversation.
 await page.getByRole('button',{name:'Delete recording'}).click()
 await page.getByRole('button',{name:'Keep it'}).click()
 await expect(page.getByLabel('Recording of this call')).toBeVisible()
 await page.getByRole('button',{name:'Delete recording'}).click()
 await page.getByRole('alert').getByRole('button',{name:'Delete recording'}).click()
 await expect(page.getByText('No recording is kept for this call.')).toBeVisible()
 await expect(page.getByText('What was said')).toBeVisible()
 // The real review model finds that delivery is not in the knowledge.
 await expect(page.getByRole('heading',{name:'Not in your knowledge'})).toBeVisible({timeout:40_000})
 await shot(page,'review')
 expect((await new AxeBuilder({page}).analyze()).violations.map(v=>v.id+' '+v.nodes[0].target)).toEqual([])
 await page.getByRole('button',{name:/^Add an answer for/}).first().click()
 await expect(page.getByLabel('Title')).toHaveValue(/deliver/i)
})

test('speaking over the agent silences it at once, and a dropped line still keeps the conversation',async({page})=>{
 test.setTimeout(120_000)
 const engine=await standIn(page,9_000)
 await signIn(page)
 await page.goto('/#telecalling/call-someone')
 await expect(page.getByText('Calls to customers start once a phone number is connected.')).toBeVisible()
 // Every call is recorded, a dropped one too.
 let uploads=0
 page.on('request',r=>{if(r.method()==='PUT'&&r.url().endsWith('/recording'))uploads++})
 await page.getByRole('button',{name:/^Talk to/}).click()
 await expect.poll(()=>engine.cut,{timeout:30_000}).toBeGreaterThanOrEqual(1)
 await expect(page.getByRole('status').filter({hasText:'Listening'})).toBeVisible({timeout:1_000})
 await engine.socket?.close({code:1011,reason:'gone'})
 await expect(page.getByText('The connection was lost')).toBeVisible()
 await expect(page.getByText('Interruptions')).toBeVisible()
 await expect(page.getByLabel('Recording of this call')).toBeVisible()
 expect(uploads).toBe(1)
 await expect(page.getByText('Do you deliver to Warangal?').first()).toBeVisible()
})

test('the agent can hang up unless the caller goes on, and that is not reported as a lost connection',async({page})=>{
 test.setTimeout(120_000)
 const engine=await standIn(page,900)
 await signIn(page)
 await page.getByRole('button',{name:/^Talk to/}).click()
 await expect(page.getByRole('status').filter({hasText:'Listening'})).toBeVisible()
 const hangUp=()=>engine.socket?.send(Buffer.from(JSON.stringify({toolCall:{functionCalls:[{id:'1',name:'end_call',args:{}}]}})))
 // The caller goes on talking: the call stays open and the agent is told.
 const quietFor=()=>Date.now()-engine.heardAt
 await expect.poll(quietFor,{intervals:[50]}).toBeGreaterThan(1_500)
 await expect.poll(quietFor,{intervals:[20]}).toBeLessThan(200)
 hangUp()
 await expect.poll(()=>engine.keptOpen).toBe(1)
 await expect(page.getByRole('button',{name:'End call'})).toBeVisible()
 // Silence after the goodbye: now it ends.
 await page.getByRole('button',{name:'Mute',exact:true}).click()
 hangUp()
 await expect(page.getByText('The agent ended it')).toBeVisible()
 await expect(page.getByLabel('Recording of this call')).toBeVisible()
 // The list of past calls plays it too.
 await page.getByRole('button',{name:'Test calls'}).click()
 await page.getByRole('button',{name:/^Play the recording of/}).click()
 await expect(page.getByLabel('Recording of this call')).toBeVisible()
})

test('a muted caller is told so, and the call closes itself if they stay muted',async({page})=>{
 test.setTimeout(120_000)
 const engine=await standIn(page,900)
 await signIn(page)
 await page.getByRole('button',{name:/^Talk to/}).click()
 await expect(page.getByRole('status').filter({hasText:'Listening'})).toBeVisible()
 await page.getByRole('button',{name:'Mute',exact:true}).click()
 await expect.poll(()=>engine.notes,{timeout:20_000}).toContain('it seems they are on mute')
 expect(engine.notes).not.toContain('stayed muted')
 await expect.poll(()=>engine.notes,{timeout:35_000}).toContain('stayed muted')
 await expect(page.getByText('The agent ended it')).toBeVisible({timeout:20_000})
})

test('noise with no words in it does not keep the call open: two prompts, then a goodbye',async({page})=>{
 test.setTimeout(120_000)
 const engine=await standIn(page,900,true)
 await signIn(page)
 await page.getByRole('button',{name:/^Talk to/}).click()
 await expect(page.getByRole('status').filter({hasText:'Listening'})).toBeVisible()
 await expect(page.getByText('The agent ended it')).toBeVisible({timeout:70_000})
 expect(engine.notes.match(/has been silent/g)).toHaveLength(2)
})
