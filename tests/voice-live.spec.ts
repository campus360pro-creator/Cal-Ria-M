import {createServer,type Server} from 'node:http'
import {writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import {expect as base,test,type Page,type WebSocketRoute} from '@playwright/test'

// The calling agent against a running backend whose SARVAM_BASE_URL is http://127.0.0.1:4299 (the stand-in below).
// Never point this at a shared database. What it proves is our side: the real service's speed and answers need a real call.
/** The database is hosted, so answers take longer than the default wait. */
const expect=base.configure({timeout:20_000})
const email=process.env.CRM_LIVE_EMAIL,password=process.env.CRM_LIVE_PASSWORD
test.skip(!email||!password,'needs a live test workspace')

const RATE=16_000,REPLY_AFTER=600,SPEECH=1_200,PAUSE=4_000
const tone=(ms:number,loud:(t:number)=>number)=>{const b=Buffer.alloc(RATE*ms/1000*2);for(let i=0;i<b.length/2;i++){const t=i/RATE;b.writeInt16LE(Math.round(32767*loud(t)*[1,2,3,4,5].reduce((n,k)=>n+Math.sin(2*Math.PI*140*k*t)/k,0)/2.3),i*2)}return b}
/** The fake microphone: syllable-like sound, then a pause, over and over. */
const wav=join(tmpdir(),'crm-voice-test.wav')
{
 const pcm=Buffer.concat([Buffer.alloc(RATE*2),tone(SPEECH,t=>0.55*Math.abs(Math.sin(2*Math.PI*2.5*t))),Buffer.alloc(RATE*PAUSE/1000*2)]),head=Buffer.alloc(44)
 head.write('RIFF',0);head.writeUInt32LE(36+pcm.length,4);head.write('WAVEfmt ',8);head.writeUInt32LE(16,16);head.writeUInt16LE(1,20);head.writeUInt16LE(1,22);head.writeUInt32LE(RATE,24);head.writeUInt32LE(RATE*2,28);head.writeUInt16LE(2,32);head.writeUInt16LE(16,34);head.write('data',36);head.writeUInt32LE(pcm.length,40)
 writeFileSync(wav,Buffer.concat([head,pcm]))
}
test.use({permissions:['microphone'],launchOptions:{executablePath:process.env.CRM_CHROME_PATH,args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+wav]}})

let server:Server
test.beforeAll(async()=>{
 server=createServer((_,res)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({url:'ws://voice.test/session?token=once',reference_id:'ref'}))})
 await new Promise<void>(done=>server.listen(4299,'127.0.0.1',done))
})
test.afterAll(()=>{server.close()})

type Message={type:string;audio_base64?:string;agent_variables?:Record<string,string>;initial_bot_message?:string;initial_language_name?:string}
/** Follows the service's message types: answers REPLY_AFTER ms after the caller's last sound, and stops when spoken over. */
async function standIn(page:Page,replyMs:number){
 const seen:{start?:Message;socket?:WebSocketRoute;answers:number;cut:number}={answers:0,cut:0}
 await page.routeWebSocket(/voice\.test/,ws=>{
  seen.socket=ws
  let lastSound=0,speakingUntil=0,waiting=false
  const send=(message:object)=>ws.send(JSON.stringify({origin:'server',timestamp:Date.now()/1000,event_id:'1',...message}))
  const say=(text:string,ms:number)=>{
   send({type:'server.event.transcription',role:'bot',content:text})
   send({type:'server.media.audio_chunk',status:'pending',audio_base64:tone(ms,()=>0.3).toString('base64'),sample_rate:RATE})
   send({type:'server.media.audio_chunk',status:'completed',audio_base64:''})
   speakingUntil=Date.now()+ms
  }
  ws.onMessage(raw=>{
   const m=JSON.parse(String(raw)) as Message
   if(m.type==='client.action.interaction_start'){seen.start=m;send({type:'server.action.interaction_connected',reference_id:'ref',interaction_id:'20261223/test'});say(m.initial_bot_message??'',400);return}
   if(m.type!=='client.media.audio_chunk'||!m.audio_base64)return
   const pcm=Buffer.from(m.audio_base64,'base64');let sum=0
   for(let i=0;i<pcm.length;i+=2)sum+=(pcm.readInt16LE(i)/32768)**2
   if(Math.sqrt(sum/(pcm.length/2))<0.02)return
   lastSound=Date.now()
   if(Date.now()<speakingUntil){speakingUntil=0;seen.cut++;send({type:'server.event.user_interrupt'})}
   if(waiting)return
   waiting=true
   const answer=()=>{
    const quiet=Date.now()-lastSound
    if(quiet<REPLY_AFTER){setTimeout(answer,REPLY_AFTER-quiet);return}
    waiting=false
    send({type:'server.event.transcription',role:'user',content:'Do you deliver to Warangal?'})
    say('Yes. Delivery to Warangal is free on every order.',replyMs)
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
 await tab(page,'What the agent knows')
 await page.getByLabel('Knowledge file').setInputFiles({name:'shop_timings.csv',mimeType:'text/csv',buffer:Buffer.from('Day,Open\nMonday to Saturday,9 am to 7 pm\n')})
 await expect(page.getByLabel('Title')).toHaveValue('shop timings')
 await page.getByRole('button',{name:'Save',exact:true}).click()
 await expect(page.getByText('shop timings').first()).toBeVisible()
 await shot(page,'knowledge')
 await tab(page,'Test call')
 await page.getByRole('button',{name:'Telugu',exact:true}).click()
 await expect(page.getByText('This call will not be recorded.')).toBeVisible()
 await page.getByText('Privacy: what happens to your voice and words').click()
 await expect(page.getByText('It is made only if you agree')).toBeVisible()
 await shot(page,'consent')
 expect((await new AxeBuilder({page}).analyze()).violations.map(v=>v.id+' '+v.nodes[0].target)).toEqual([])
 await page.getByText('I agree to this call being recorded').click()
 await page.getByRole('button',{name:/^Talk to/}).click()
 await expect(page.getByText('Do you deliver to Warangal?').first()).toBeVisible()
 expect(engine.start).toMatchObject({initial_language_name:'Telugu',agent_variables:{business_name:'Sri Test Ply',business_about:'We sell plywood.'}})
 expect(engine.start?.agent_variables?.knowledge).toContain('9 am to 7 pm')
 expect(engine.start?.initial_bot_message).toContain('Sri Test Ply')
 await expect.poll(()=>engine.answers).toBeGreaterThanOrEqual(2)
 await page.waitForTimeout(500)
 await shot(page,'call')
 await page.getByRole('button',{name:'End call'}).click()
 await expect(page.getByRole('heading',{name:/^Telugu test/})).toBeVisible()
 const saved=(await (await page.request.get(`/api/v1/business-units/${await page.evaluate(()=>Object.entries(localStorage).find(([k])=>k.startsWith('cal-ria-live-unit:'))?.[1])}/voice/test-calls`)).json() as {items:{metrics:{replyMs:number[]};transcript:unknown[]}[]}).items[0]
 // The stand-in answers 600 ms after the last sound; what we measure may add the browser's own delay but must not lose or invent time.
 console.log('measured reply times',saved.metrics.replyMs)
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
 // Nobody agreed to a recording here.
 let uploads=0
 page.on('request',r=>{if(r.method()==='PUT'&&r.url().endsWith('/recording'))uploads++})
 await page.getByRole('button',{name:/^Talk to/}).click()
 await expect.poll(()=>engine.cut,{timeout:30_000}).toBeGreaterThanOrEqual(1)
 await expect(page.getByRole('status').filter({hasText:'Listening'})).toBeVisible({timeout:1_000})
 await engine.socket?.close({code:1011,reason:'gone'})
 await expect(page.getByText('The connection was lost')).toBeVisible()
 await expect(page.getByText('Interruptions')).toBeVisible()
 await expect(page.getByText('No recording is kept for this call.')).toBeVisible()
 expect(uploads).toBe(0)
 await expect(page.getByText('Do you deliver to Warangal?').first()).toBeVisible()
})

test('a call the service ends itself is not reported as a lost connection',async({page})=>{
 test.setTimeout(120_000)
 const engine=await standIn(page,900)
 await signIn(page)
 await page.getByText('I agree to this call being recorded').click()
 await page.getByRole('button',{name:/^Talk to/}).click()
 await expect(page.getByRole('status').filter({hasText:'Listening'})).toBeVisible()
 engine.socket?.send(JSON.stringify({origin:'server',timestamp:Date.now()/1000,event_id:'1',type:'server.action.interaction_end'}))
 await engine.socket?.close({code:1000,reason:''})
 await expect(page.getByText('The agent ended it')).toBeVisible()
 await expect(page.getByLabel('Recording of this call')).toBeVisible()
})
