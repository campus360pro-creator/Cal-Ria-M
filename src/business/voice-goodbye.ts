const BYE=new Set(['bye','byebye','goodbye','బాయ్','బై','बाय','बाई','अलविदा','टाटा'])
/** Saying outright to end the call, in the three languages and in either script. */
const END_IT=/hang ?up|(end|cut|disconnect) (the |this )?call|call (cut|end|disconnect)|that'?s (all|it)\b|कट (कर|करो|दो|दीजिए)|(कॉल|फ़ोन|फोन) (रख|काट|बंद)|बस इतना ही|కాల్ (కట్|పెట్టేయ|ఎండ్)|కట్ (చేయ|చెయ|కర్)|పెట్టేయ(ండి|వచ్చు)|फोन रखती|फोन रखता/i
const NOT=new Set(['no','not','dont','don\'t','wait','stop','లేదు','వద్దు','ఆగండి','मत','नहीं','रुको','रुकिए'])
const THANKS=/thank ?(you|s)|थैंक|धन्यवाद|శుక్రియా|शुक्रिया|థాంక్|థాంక్యూ|ధన్యవాద/i
/** The agent's own parting words. It does not always hang up after saying them. */
export const FAREWELL=/\bbye\b|goodbye|have a (great|good|nice|lovely|wonderful) [\w ]{0,15}(day|evening|night|one|weekend)|see you (tomorrow|soon|then|there)|talk (to you )?soon|take care[.!]*$|బాయ్|ఉంటాన(ండి|ు)|మళ్ళీ కలుద్దాం|अलविदा|बाय|फिर मिल(ते|ेंगे)|आपका दिन (शुभ|अच्छा)/i
/** A longer sentence says more than goodbye. */
const BYE_WORDS=8,END_WORDS=10,THANKS_WORDS=6

/**
 * Takes the hint that a caller is done. A goodbye or a request to end ends the call without asking; a thank-you ends it
 * only if nothing more follows. The app decides this itself, because the agent does not always hang up when it should.
 */
export class Goodbye{
 private words=''
 /** The caller thanked and may be leaving: silence now ends the call. */
 leaving=false
 /** The caller is done: the call ends after the agent's next words. */
 closing=false
 heard(text:string){this.words+=text}
 get waiting(){return Boolean(this.words.trim())}
 /** The agent starts to answer, so the caller's sentence is complete. True when that sentence ends the call. */
 answered(){
  const sentence=this.words.toLowerCase(),words=sentence.split(/[\s,.!?;:।|"“”-]+/).filter(Boolean)
  this.words=''
  if(!words.length)return false
  const not=words.some(word=>NOT.has(word))
  const bye=words.some(word=>BYE.has(word))&&words.length<=BYE_WORDS
  const end=END_IT.test(words.join(' '))&&!not&&words.length<=END_WORDS
  this.closing=bye||end
  // "No, thank you" declines and takes leave, so a thank-you counts with or without a "no".
  this.leaving=this.closing||THANKS.test(sentence)&&words.length<=THANKS_WORDS
  return this.closing
 }
}
