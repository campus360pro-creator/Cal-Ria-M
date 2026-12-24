'use client'
import {useEffect,useState} from 'react'
import {Dropdown,DropdownTrigger,DropdownPopover,DropdownItem} from '@/components/base/dropdown/dropdown'
import {Button} from '@/components/base/buttons/button'
import {RiDownloadLine,RiPrinterLine} from '@remixicon/react'
import {useWithImages} from '../api/stored-files'
import {exportPDF,exportWord,type ExportDocument} from './quote-files'
import {exportExcel} from './quote-xlsx'

const preload=()=>{void import('jspdf');void import('jspdf-autotable');void import('docx')}

export function QuoteExport({menu=false,...input}:ExportDocument&{menu?:boolean}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[open,setOpen]=useState(false)
 const withImages=useWithImages()
 useEffect(()=>{const id=window.setTimeout(preload,1500);return ()=>window.clearTimeout(id)},[])
 async function download(build:(value:ExportDocument)=>Promise<void>){
  setBusy(true);setError('')
  try{await build({...input,draft:{...input.draft,template:await withImages(input.draft.template)}})}catch{setError('The export could not be created. Try again or use Print.')}
  finally{setBusy(false)}
 }
 if(menu)return <div>
  <Dropdown isOpen={open} onOpenChange={setOpen}><DropdownTrigger className="button" isDisabled={busy}><RiDownloadLine size={16} aria-hidden/> Download</DropdownTrigger><DropdownPopover aria-label="Download quotation" variant="compact">
   <DropdownItem onSelect={()=>{setOpen(false);void download(exportPDF)}}>PDF</DropdownItem>
   <DropdownItem onSelect={()=>{setOpen(false);void download(exportWord)}}>Word (.docx)</DropdownItem>
   <DropdownItem onSelect={()=>{setOpen(false);void download(exportExcel)}}>Excel (.xlsx)</DropdownItem>
   <DropdownItem onSelect={()=>{setOpen(false);window.print()}}>Print</DropdownItem>
  </DropdownPopover></Dropdown>
  {error&&<p role="alert" className="text-body-2-regular text-text-error-primary">{error}</p>}
 </div>
 return <div className="flex flex-wrap gap-2" aria-label="Document exports">
  <Button variant="secondary" leadingIcon={RiDownloadLine} disabled={busy} onClick={()=>void download(exportPDF)}>PDF</Button>
  <Button variant="secondary" leadingIcon={RiDownloadLine} disabled={busy} onClick={()=>void download(exportWord)}>Word (.docx)</Button>
  <Button variant="secondary" leadingIcon={RiDownloadLine} disabled={busy} onClick={()=>void download(exportExcel)}>Excel (.xlsx)</Button>
  <Button variant="secondary" leadingIcon={RiPrinterLine} onClick={()=>window.print()}>Print</Button>
  {error&&<p role="alert" className="text-body-2-regular text-text-error-primary">{error}</p>}
 </div>
}
