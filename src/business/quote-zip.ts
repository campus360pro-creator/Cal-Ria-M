/** A zip archive with stored (uncompressed) entries, which is all an .xlsx file needs. */
const TABLE=Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0})
const crc=(bytes:Uint8Array)=>{let c=0xffffffff;for(const b of bytes)c=TABLE[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0}

export function zip(files:Record<string,string|Uint8Array>):Uint8Array<ArrayBuffer>{
 const encoder=new TextEncoder(),parts:Uint8Array[]=[],directory:Uint8Array[]=[]
 let offset=0
 /** Little-endian fields: [value, bytes]. */
 const record=(fields:[number,2|4][])=>{
  const out=new Uint8Array(fields.reduce((n,[,size])=>n+size,0)),view=new DataView(out.buffer)
  let at=0
  for(const [value,size] of fields){if(size===2)view.setUint16(at,value,true);else view.setUint32(at,value,true);at+=size}
  return out
 }
 for(const [path,content] of Object.entries(files)){
  const name=encoder.encode(path),data=typeof content==='string'?encoder.encode(content):content,sum=crc(data)
  // Version, flags (UTF-8 names), method, time, date (1 Jan 1980), CRC, sizes, name and extra lengths.
  const common:[number,2|4][]=[[20,2],[0x800,2],[0,2],[0,2],[0x21,2],[sum,4],[data.length,4],[data.length,4],[name.length,2],[0,2]]
  const local=record([[0x04034b50,4],...common])
  parts.push(local,name,data)
  directory.push(record([[0x02014b50,4],[20,2],...common,[0,2],[0,2],[0,2],[0,4],[offset,4]]),name)
  offset+=local.length+name.length+data.length
 }
 const size=directory.reduce((n,p)=>n+p.length,0),count=Object.keys(files).length
 const all=[...parts,...directory,record([[0x06054b50,4],[0,2],[0,2],[count,2],[count,2],[size,4],[offset,4],[0,2]])]
 const out=new Uint8Array(all.reduce((n,p)=>n+p.length,0))
 let at=0
 for(const part of all){out.set(part,at);at+=part.length}
 return out
}
