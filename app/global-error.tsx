'use client'
/** Only when the page frame itself fails, so it cannot rely on the app's styles. */
export default function GlobalError({reset}:{error:Error;reset:()=>void}){
 return <html lang="en"><body style={{fontFamily:'system-ui',padding:32}}><h1>Something went wrong</h1><p>Anything already saved is safe.</p><button type="button" onClick={reset}>Try again</button></body></html>
}
