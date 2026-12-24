'use client'
import {useEffect} from 'react'
import {Button} from '@/components/base/buttons/button'
import {NoticePage} from '../src/notice-page'
/** Any screen that fails while drawing: the person can carry on instead of facing a blank page. */
export default function ErrorPage({error,reset}:{error:Error&{digest?:string};reset:()=>void}){
 useEffect(()=>{console.error(error)},[error])
 return <NoticePage title="Something went wrong" text="This screen stopped working. Anything already saved is safe."><Button onClick={reset}>Try again</Button><Button variant="secondary" onClick={()=>window.location.assign('/')}>Go to Home</Button></NoticePage>
}
