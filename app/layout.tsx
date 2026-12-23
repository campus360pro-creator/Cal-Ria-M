import type {Metadata} from 'next'
import '@/styles/globals.css'
import {DirectionProvider} from '@/components/foundations/direction/direction'
import './globals.css'
import './design-system.css'
import './business.css'
import './workspace.css'
import './lucent.css'
import './quote-themes.css'

export const metadata:Metadata={title:'Cal-Ria-M | CRM Workspace',description:'Caliberont Technologies CRM workspace'}
export default function RootLayout({children}:{children:React.ReactNode}) {
 return <html lang="en" dir="ltr"><body><DirectionProvider locale="en-IN">{children}</DirectionProvider></body></html>
}
