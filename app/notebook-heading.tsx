import type {ReactNode} from 'react';

export function NotebookMascot({animal='fox',className=''}:{animal?:'fox'|'owl';className?:string}){
 return <img className={`notebook-mascot ${className}`} src={`/illustrations/${animal}-guide.webp`} width={400} height={400} alt="" aria-hidden="true" decoding="async"/>;
}

export default function NotebookHeading({eyebrow,title,description,animal='fox',children,id}:{eyebrow:string;title:ReactNode;description?:ReactNode;animal?:'fox'|'owl';children?:ReactNode;id?:string}){
 return <div className="notebook-heading"><div className="notebook-heading-copy"><p className="eyebrow">{eyebrow}</p><h1 id={id}>{title}</h1>{description&&<p className="notebook-description">{description}</p>}{children&&<div className="button-row notebook-heading-actions">{children}</div>}</div><NotebookMascot animal={animal}/></div>;
}
