import {useEffect,useRef,useState,type SyntheticEvent} from 'react';
import {createCoverQueue} from '../domain/coverQueue';

const admit=createCoverQueue(4);
// One observer per document. Unlike native lazy loading, this does not admit
// covers several screens away on a fast connection.
const listeners=new Map<Element,(visible:boolean)=>void>();
let observer:IntersectionObserver|undefined;
function observe(element:Element,callback:(visible:boolean)=>void){
  if(typeof IntersectionObserver==='undefined'){callback(true);return ()=>{};}
  observer??=new IntersectionObserver(records=>{
    for(const record of records)listeners.get(record.target)?.(record.isIntersecting&&record.intersectionRatio>0);
  },{rootMargin:'0px',threshold:0});
  listeners.set(element,callback);observer.observe(element);
  return ()=>{listeners.delete(element);observer?.unobserve(element);};
}
type Props={
  url:string; alt?:string; className?:string; priority?:boolean;
  onFailure?:()=>void; onLoaded?:(image:HTMLImageElement)=>void;
};
/** Reuse the browser's HTTP cache. Never fetch image bytes with credentials,
 * widen CSP, store the viewing history on disk, or replace the original URL.
 * Only admitted images receive src. Failed or stalled requests release slots.
 */
function QueuedImage({url,alt='',className,priority=false,onFailure,onLoaded}:Props){
  const image=useRef<HTMLImageElement>(null);
  const finish=useRef<(()=>void)|undefined>(undefined);
  const failure=useRef(onFailure);failure.current=onFailure;
  const loaded=useRef(onLoaded);loaded.current=onLoaded;
  const [requested,setRequested]=useState(false);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const element=image.current;if(!element)return;
    let active=true,started=false,settled=false;
    let cancel:(()=>void)|undefined;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const complete=()=>{
      if(settled)return;
      settled=true;clearTimeout(timer);cancel?.();cancel=undefined;
    };
    finish.current=complete;
    const change=(visible:boolean)=>{
      if(!active||settled||started)return;
      if(!visible){cancel?.();cancel=undefined;return;}
      if(cancel)return;
      cancel=admit(()=>{
        if(!active)return;
        started=true;setRequested(true);
        timer=setTimeout(()=>{
          if(!active||settled)return;
          complete();setFailed(true);failure.current?.();
        },20000);
      },priority);
    };
    const stop=priority?(()=>{change(true);return ()=>{};})():observe(element,change);
    return ()=>{
      active=false;stop();complete();finish.current=undefined;
      // StrictMode replay / priority changes must not leave an unadmitted src.
      setRequested(false);
    };
  },[url,priority]);
  return <img ref={image} src={requested&&!failed?url:undefined} alt={alt}
    className={className} data-cover-waiting={!requested||failed?true:undefined}
    decoding="async" referrerPolicy="no-referrer"
    onLoad={(event:SyntheticEvent<HTMLImageElement>)=>{
      finish.current?.();loaded.current?.(event.currentTarget);
    }}
    onError={()=>{finish.current?.();setFailed(true);failure.current?.();}}/>;
}
export function PosterImage(props:Props){return <QueuedImage key={props.url} {...props}/>;}
