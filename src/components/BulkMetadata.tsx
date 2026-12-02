import { useEffect, useRef, useState } from 'react';
import { loadReference } from '../domain/animeReference';
import { applyMetadata, exactCandidate } from '../domain/metadata';
import { detailMetadata, searchMetadata } from '../domain/metadataClient';
import type { LibrarySnapshot } from '../domain/library';
import type { AnimeEntry } from '../domain/types';

type Props = {
  snapshot: LibrarySnapshot;
  disabled: boolean;
  onRunning: (running:boolean)=>void;
  checkpoint: (next:LibrarySnapshot)=>Promise<LibrarySnapshot>;
  review: (entry:AnimeEntry)=>void;
};
export function BulkMetadata({snapshot,disabled,onRunning,checkpoint,review}:Props){
  const [running,setRunning]=useState(false);
  const [notice,setNotice]=useState('');
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>controller.current?.abort(),[]);
  const active=snapshot.entries.filter(entry=>!snapshot.archivedAnimeIds?.includes(entry.id));
  const pending=active.filter(entry=>entry.needsMetadataReview===undefined&&entry.reference202627===undefined);
  const queue=active.filter(entry=>entry.needsMetadataReview);
  async function run(){
    if(controller.current||disabled)return;
    const ac=new AbortController();
    controller.current=ac;setRunning(true);onRunning(true);
    let latest=snapshot;
    try {
      const reference=await loadReference();
      for(const entry of pending){
        ac.signal.throwIfAborted();
        setNotice('Looking up '+entry.title+'…');
        const known=[entry.title,...entry.aliases];
        const options=reference.lookup(known,entry.releaseYear);
        const match=options.length===1?options[0]:undefined;
        const titles=[...new Set([...known,...(match?[match.title,...match.aliases]:[])])].filter(s=>s.length<=200).slice(0,4);
        let providerId=entry.metadataSources?.at(-1)?.externalId;
        for(const title of titles){
          if(providerId||(match&&match.format!=='TV'))break;
          const matches=await searchMetadata(title,ac.signal);
          const candidate=exactCandidate(titles,matches.filter(m=>!entry.releaseYear||!m.releaseYear||entry.releaseYear===m.releaseYear));
          if(candidate)providerId=candidate.externalId;
          if(matches.length>1&&!candidate)break;
        }
        const taken=latest.entries.some(other=>other.id!==entry.id&&other.metadataSources?.some(source=>source.externalId===providerId));
        const next=providerId&&!taken
          ?applyMetadata(latest,entry.id,await detailMetadata(providerId,ac.signal),new Date().toISOString())
          :{...latest,entries:latest.entries.map(a=>a.id===entry.id?{...a,needsMetadataReview:true}:a)};
        ac.signal.throwIfAborted();
        latest=await checkpoint({...next,entries:next.entries.map(a=>a.id!==entry.id?a:{
          ...a,reference202627:match?.id,needsMetadataReview:!match||(!providerId&&match.format==='TV')||taken||false
        })});
      }
      setNotice('Library enrichment complete.');
    } catch(error){
      setNotice(ac.signal.aborted?'Paused. Completed titles are saved.':error instanceof Error?error.message:'Lookup interrupted.');
    } finally {
      controller.current=null;setRunning(false);onRunning(false);
    }
  }
  async function recheck(){
    if(controller.current||disabled)return;
    const ac=new AbortController();
    controller.current=ac;setRunning(true);onRunning(true);
    try {
      const reference=await loadReference();
      ac.signal.throwIfAborted();
      const unresolved=new Set(queue.filter(e=>e.reference202627===undefined).map(e=>e.id));
      let linked=0;
      const entries=snapshot.entries.map(entry=>{
        if(!unresolved.has(entry.id))return entry;
        const options=reference.lookup([entry.title,...entry.aliases],entry.releaseYear);
        if(options.length!==1)return entry;
        const match=options[0]!;
        linked++;
        return {...entry,reference202627:match.id,needsMetadataReview:match.format==='TV'&&!entry.metadataSources?.length};
      });
      if(linked)await checkpoint({...snapshot,entries});
      setNotice(linked?linked+(linked===1?' reference match saved.':' reference matches saved.'):'No new unique reference matches.');
    }catch(error){setNotice(ac.signal.aborted?'Recheck paused.':error instanceof Error?error.message:'Recheck interrupted.');}
    finally{controller.current=null;setRunning(false);onRunning(false);}
  }
  return <details className="metadata-panel"><summary>Enrich library metadata{queue.length?' · '+queue.length+' to review':''}</summary>
    <p>Search TVmaze using titles and aliases. Each result is saved to your private journal. Keep this tab open during lookup.</p>
    <p>{active.length-pending.length} of {active.length} processed · {queue.length} to review</p>
    {running?<button onClick={()=>controller.current?.abort()}>Pause enrichment</button>:<button disabled={disabled||!pending.length} onClick={()=>void run()}>Enrich remaining library ({pending.length})</button>}
    <span role="status">{notice}</span>
    {queue.length>0&&<details><summary>Review uncertain matches</summary>{queue.some(e=>e.reference202627===undefined)&&<button disabled={running||disabled} onClick={()=>void recheck()}>Recheck unresolved titles</button>}<ul>{queue.map(entry=><li key={entry.id}><button disabled={running||disabled} onClick={()=>review(entry)}>{entry.title}</button></li>)}</ul></details>}
  </details>;
}
