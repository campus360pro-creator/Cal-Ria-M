import type {ReactNode} from 'react'

/** A whole page with one message: missing pages and unexpected errors. */
export function NoticePage({title,text,children}:{title:string;text:string;children:ReactNode}){
 return <main className="customer-portal"><section className="panel portal-notice" role="alert"><h1>{title}</h1><p>{text}</p><div className="page-actions">{children}</div></section></main>
}
