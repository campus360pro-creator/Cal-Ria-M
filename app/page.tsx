'use client'
import {AppQueryProvider,LiveProvider} from '../src/api/session'
import {Shell} from '../src/shell'
export default function Page(){return <AppQueryProvider><LiveProvider><Shell/></LiveProvider></AppQueryProvider>}
