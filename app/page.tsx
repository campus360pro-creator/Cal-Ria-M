'use client'
import {AppQueryProvider,LiveProvider} from '../src/api/session'
import {Gate} from '../src/gate'
import {Shell} from '../src/shell'
export default function Page(){return <AppQueryProvider><Gate><LiveProvider><Shell/></LiveProvider></Gate></AppQueryProvider>}
