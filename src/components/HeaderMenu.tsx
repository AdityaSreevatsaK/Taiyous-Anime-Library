import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
/** Compact non-modal disclosure: native button, outside-click and Escape dismissal. */
export function HeaderMenu({label,children,trigger,className='',disabled=false}:{label:string;children:(close:()=>void)=>ReactNode;trigger:ReactNode;className?:string;disabled?:boolean}){
  const [open,setOpen]=useState(false);
  const panelId=useId();
  const root=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null);
  const close=()=>setOpen(false);
  useEffect(()=>{
    if(!open)return;
    const outside=(event:PointerEvent)=>{if(event.target instanceof Node&&!root.current?.contains(event.target))setOpen(false);};
    const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();setOpen(false);button.current?.focus();}};
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key);};
  },[open]);
  return <div className={'header-menu '+className} ref={root}>
    <button type="button" ref={button} className="header-menu-trigger" aria-label={label} title={label} aria-expanded={open} aria-controls={open?panelId:undefined} disabled={disabled} onClick={()=>setOpen(v=>!v)}>{trigger}</button>
    {open&&<div id={panelId} className="header-menu-panel" role="group" aria-label={label}>{children(close)}</div>}
  </div>;
}
export function UiIcon({name}:{name:'cloud'|'settings'|'search'|'grid'|'list'|'filter'|'sort'|'chevron'}){
 const paths={cloud:<path d="M20 18H6a4 4 0 0 1-.4-8 6.5 6.5 0 0 1 12.5-1.2A4.6 4.6 0 0 1 20 18Z"/>,settings:<><path d="M4 7h16M4 12h16M4 17h16"/><circle cx="8" cy="7" r="2" fill="currentColor"/><circle cx="16" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="17" r="2" fill="currentColor"/></>,search:<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></>,grid:<><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,list:<path d="M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1"/>,filter:<path d="M3 5h18l-7 8v6l-4 2v-8Z"/>,sort:<path d="M8 3v18m-4-4 4 4 4-4m4-14v18m-4-14 4-4 4 4"/>,chevron:<path d="m6 9 6 6 6-6"/>};
 return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}
