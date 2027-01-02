export type Spoken='Telugu'|'Hindi'|'English'

/** Fewer letters than this ("Okay", "Yes.") do not tell which language someone is speaking. */
const ENOUGH_LETTERS=12
/** A name such as "Silver Oak County" is in English letters in every language, so English needs a longer look. */
const ENGLISH_WORDS=4,ENGLISH_LETTERS=30

/**
 * The language of a piece of transcript, told by its letters. Names and business words stay in English letters inside a
 * Telugu or Hindi sentence, so a third of the letters is enough for those. Null when there is too little to tell.
 */
export function languageOf(text:string):Spoken|null{
 const count=(letters:RegExp)=>text.match(letters)?.length??0
 const telugu=count(/[\u0C00-\u0C7F]/g),hindi=count(/[\u0900-\u097F]/g),english=count(/[A-Za-z]/g),all=telugu+hindi+english
 if(all<ENOUGH_LETTERS)return null
 if(Math.max(telugu,hindi)*3<all)return 'English'
 return telugu>=hindi?'Telugu':'Hindi'
}

/**
 * Everyday Hindi words, also as Hyderabad says them, written in Telugu letters. The speech service often writes Hindi
 * that way, above all after some Telugu. None of these is a Telugu word.
 */
const HINDI_IN_TELUGU=new Set(`క్యా హై హైం హూ హూఁ మే మేం మైం ముఝే ముజే మేరా మేరే మేరీ మేరేకో ఆప్ ఆప్కా ఆప్కి ఆప్కే ఆప్కో కా కీ కి కే కో సే లియే కబ్ కౌన్ కౌనసా కౌనసే కైసా కైసే కైసీ కిత్నా కితనా కితనే కహా కహాఁ క్యోం క్యూ నహీ నహి నై ఔర్ బోలో బోల్ బతావో బతాఇయే బతాయే హోనా హోతా హోతీ హోతే రెహతా రహతా రెహతీ సక్తా సక్తీ సక్తి సకతా సకతీ చాహియే చాహతా చాహతీ దేఖ్నా దేఖ్నే దేఖ్ లేనా దేనా కరో కరనా కరూంగా కరూంగీ ఆవూంగా ఆవూంగీ జానా గయా గయీ థా థీ మగర్ లేకిన్ అగర్ బహుత్ బహోత్ యహాం వహాం యహా వహా ఉధర్ ఇధర్ పైసే పైసా వాలా వాలీ నక్కో కుచ్ సబ్ అచ్చి అచ్ఛా అచ్ఛీ బిల్కుల్ గుస్సా డర్ లగ్ రహా రహీ రహే మిలా మిలేగా సైచ్ కల్ వో యే ఇస్ ఉస్ హమ్ హమారా తుమ్ ఉస్కి పలే కట్ దో ఠీక్ హాంజీ దీజియే రఖో జరూరత్ పతా మత్ ఫిర్ అభీ`.split(/\s+/))
/** Everyday Hindi words in English letters, as the speech service sometimes writes them. None is an English or Telugu word. */
const HINDI_IN_ENGLISH=new Set('hai hain kya kyaa kitna kitne kitni mujhe mujhko mereko mera meri chahiye chahie nahi nahin nai kaha kahan batao bataiye bataye bolo boliye kaise kaisa kaisi kyun kyu aur wala wali karo karna karenge hoga hogi milega milta aap aapka aapke apna yahan wahan paisa accha acha theek thik abhi kuch sakta sakte dekhna lena dena'.split(' '))
const isRomanHindi=(words:string[])=>{
 const hindi=words.filter(word=>HINDI_IN_ENGLISH.has(word.toLowerCase())).length
 return hindi>=2&&hindi*3>=words.length
}
const wordsOf=(text:string)=>text.split(/[\s,.!?;:।|"'-]+/).filter(Boolean)
const TELUGU=/[\u0C00-\u0C7F]/,DEVANAGARI=/[\u0900-\u097F]/

const TELUGU_WORDS=new Set(['నేను','నాకు','మీరు','అండి','కావాలి','ఉంది','అవును','సరే'])

/** Whether a sentence is Hindi although some or all of it is written in Telugu letters. */
export function isHindi(text:string){
 let hindi=0,telugu=0,inTelugu=0
 for(const word of wordsOf(text)){
  if(HINDI_IN_TELUGU.has(word)){hindi++;inTelugu++}
  else if(DEVANAGARI.test(word))hindi++
  else if(TELUGU.test(word))telugu++
 }
 // Two such words at least, so that one look-alike in a Telugu sentence changes nothing.
 return inTelugu>=1&&hindi>=2&&hindi>telugu
}

/**
 * The same words in Hindi letters. The two scripts share one layout in Unicode, 0x300 apart; only Telugu's short
 * "e" and "o" have no everyday Hindi letter.
 */
export function inHindiLetters(text:string){
 // Plainly Telugu words stay as they were, in a sentence that mixes the two.
 return text.split(/(\s+)/).map(word=>TELUGU_WORDS.has(word.replace(/[,.!?]+$/,''))?word:word.replace(/[\u0C00-\u0C7F]/g,letter=>{
  const code=letter.charCodeAt(0)
  const near=code===0x0C0E?0x0C0F:code===0x0C12?0x0C13:code===0x0C46?0x0C47:code===0x0C4A?0x0C4B:code
  return String.fromCharCode(near-0x300)
 })).join('')
}
/** A line of the caller as it should be read. */
export const asSpoken=(text:string)=>isHindi(text)?inHindiLetters(text):text

/** The caller may just have said a name. */
const spokenBy=(text:string):Spoken|null=>{
 const words=wordsOf(text)
 if(isHindi(text)||isRomanHindi(words))return 'Hindi'
 // "అండి" is how Telugu is politely spoken, so even two or three words with it are clearly Telugu.
 if(words.some(word=>word.endsWith('ండి')))return 'Telugu'
 const language=languageOf(text)
 return language==='English'&&words.length<ENGLISH_WORDS?null:language
}
/** A word or two, such as "yes", leaves the call in the language it is in. */
const SHORT_WORDS=2

export type Verdict='wait'|'right'|'wrong'
/** A caller who names a language may be asking for it, so the answer may rightly be in another one. */
const NAMES_A_LANGUAGE=/telugu|hindi|english|తెలుగు|హిందీ|ఇంగ్లీష్|हिन्दी|हिंदी|तेलुगु|अंग्रेज़ी|इंग्लिश/i

/** Compares each answer of the agent with what the caller said just before it. */
export class LanguageCheck{
 private asked=''
 private answer=''
 private done=false
 /** What the caller last spoke, as far as it could be told. */
 caller:Spoken|null=null
 /** Words of the caller that come in once the answer has been judged belong to the sentence it answered. */
 heard(text:string){
  if(this.done)return
  this.asked+=text
  this.caller=spokenBy(this.asked)??this.caller
 }
 said(text:string){this.answer+=text}
 /** Only a sentence whose language is clear is checked. `wait`: the answer is still too short to tell. */
 /** `over`: the answer is complete, so it is judged however short it is. */
 verdict(over=false):Verdict{
  const words=wordsOf(this.asked).length
  const wanted=spokenBy(this.asked)??(words&&words<=SHORT_WORDS?this.caller:null)
  if(this.done||!wanted||NAMES_A_LANGUAGE.test(this.asked))return 'right'
  const got=languageOf(this.answer)
  // The service's writing cannot be trusted between these two: with one Hindi word in the caller's sentence, a Hindi
  // answer stands, since the agent heard the voice itself.
  if(got==='Hindi'&&wanted==='Telugu'&&wordsOf(this.asked).some(word=>HINDI_IN_TELUGU.has(word)||DEVANAGARI.test(word))){this.done=true;this.asked='';return 'right'}
  // A bare "ఓకే" is "OK" in the caller's last language or in the letters it came in: an answer in either stands.
  if(got&&!spokenBy(this.asked)&&(TELUGU.test(this.asked)&&got==='Telugu'||DEVANAGARI.test(this.asked)&&got==='Hindi')){this.done=true;this.asked='';return 'right'}
  if(!got||!over&&got==='English'&&wanted!=='English'&&this.answer.length<ENGLISH_LETTERS)return 'wait'
  this.done=true
  this.asked=''
  return got===wanted?'right':'wrong'
 }
 /** The agent's turn is over. */
 next(){
  // Until the caller says enough to tell, the call is in the language of the greeting.
  this.caller??=languageOf(this.answer)
  if(this.answer)this.asked=''
  this.answer=''
  this.done=false
 }
}
