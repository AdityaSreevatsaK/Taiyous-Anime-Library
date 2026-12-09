import { useEffect, useRef, useState } from 'react';
import { loadReference } from '../domain/animeReference';
import { applyMetadata, exactCandidate, safePoster } from '../domain/metadata';
import { detailMetadata, searchMetadata } from '../domain/metadataClient';
import type { LibrarySnapshot } from '../domain/library';
import type { AnimeEntry } from '../domain/types';

type Props = {
  snapshot: LibrarySnapshot;
  reference?: Awaited<ReturnType<typeof loadReference>>;
  onOpen: (open:boolean)=>void;
  disabled: boolean;
  onRunning: (running:boolean)=>void;
  checkpoint: (next:LibrarySnapshot)=>Promise<LibrarySnapshot>;
  review: (entry:AnimeEntry)=>void;
};
export function BulkMetadata({snapshot,onOpen,reference:loadedReference,disabled,onRunning,checkpoint,review}:Props){
  const [running,setRunning]=useState(false);
  const [notice,setNotice]=useState('');
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>controller.current?.abort(),[]);
  const active=snapshot.entries.filter(entry=>!snapshot.archivedAnimeIds?.includes(entry.id));
  const pending=active.filter(entry=>entry.needsMetadataReview===undefined&&entry.reference202627===undefined);
  const queue=active.filter(entry=>entry.needsMetadataReview);
  const missing=active.filter(entry=>!safePoster(entry.artwork?.url));
  const coverTargets=missing.filter(entry=>(!entry.artwork||entry.artwork.source==='TVmaze')&&
    (entry.metadataSources?.length||(entry.reference202627!==undefined&&loadedReference?.records[entry.reference202627]?.format==='TV')));
  async function run(coverOnly=false){
    if(controller.current||disabled)return;
    const ac=new AbortController();
    controller.current=ac;setRunning(true);onRunning(true);
    let latest=snapshot;
    try {
      const reference=await loadReference();
      let added=0;
      const targets=coverOnly?coverTargets:pending;
      for(const [index,target] of targets.entries()){
        ac.signal.throwIfAborted();
        // A previous checkpoint may have merged changes from another tab or the daily job.
        // Never rebuild metadata using an entry captured before that checkpoint.
        const entry=latest.entries.find(a=>a.id===target.id);
        if(!entry||latest.archivedAnimeIds?.includes(entry.id))continue;
        if(coverOnly&&safePoster(entry.artwork?.url))continue;
        if(!coverOnly&&(entry.needsMetadataReview!==undefined||entry.reference202627!==undefined))continue;
        setNotice('Looking up '+(index+1)+' of '+targets.length+' · '+entry.title+'…');
        const known=[entry.title,...entry.aliases];
        const options=reference.lookup(known,entry.releaseYear);
        const match=entry.reference202627!==undefined?reference.records[entry.reference202627]:options.length===1?options[0]:undefined;
        if(coverOnly&&!entry.metadataSources?.length&&match?.format!=='TV')continue;
        const titles=[...new Set([...(match?[match.title]:[]),...known,...(match?.aliases??[])])].filter(s=>s.length<=200).slice(0,4);
        let providerId=entry.metadataSources?.at(-1)?.externalId;
        for(const title of titles){
          if(providerId||(match&&match.format!=='TV'))break;
          const matches=await searchMetadata(title,ac.signal);
          const year=entry.releaseYear??match?.year;
          const candidate=exactCandidate([...titles,...(match?.aliases??[])],matches.filter(m=>!year||!m.releaseYear||year===m.releaseYear));
          if(candidate)providerId=candidate.externalId;
          if(matches.length>1&&!candidate)break;
        }
        const taken=latest.entries.some(other=>other.id!==entry.id&&other.metadataSources?.some(source=>source.externalId===providerId));
        const detail=providerId&&!taken?await detailMetadata(providerId,ac.signal):undefined;
        if(coverOnly&&!safePoster(detail?.poster))continue;
        const next=detail
          ?applyMetadata(latest,entry.id,detail,new Date().toISOString())
          :{...latest,entries:latest.entries.map(a=>a.id===entry.id?{...a,needsMetadataReview:true}:a)};
        ac.signal.throwIfAborted();
        const updated=next.entries.map(a=>{
          if(a.id!==entry.id)return a;
          if(coverOnly)return {...entry,artwork:a.artwork,metadataSources:a.metadataSources,
            needsMetadataReview:entry.reference202627!==undefined?false:entry.needsMetadataReview};
          return {...a,reference202627:match?.id,needsMetadataReview:!match||(!providerId&&match.format==='TV')||taken};
        });
        latest=await checkpoint({...next,entries:updated});
        if(coverOnly)added++;
      }
      setNotice(coverOnly?'Cover lookup complete. Added '+added+' of '+targets.length+'.':'Library enrichment complete.');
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
  return <details className="metadata-panel" onToggle={e=>onOpen(e.currentTarget.open)}><summary>Enrich library metadata{queue.length?' · '+queue.length+' to review':''}</summary>
    <p>Search TVmaze using titles and aliases. Each result is saved to your private journal. Keep this tab open during lookup.</p>
    <p>{active.length-pending.length} of {active.length} processed · {queue.length} to review</p>
    {running?<button onClick={()=>controller.current?.abort()}>Pause enrichment</button>:<button disabled={disabled||!pending.length} onClick={()=>void run()}>Enrich remaining library ({pending.length})</button>}
    <p>{active.length-missing.length} of {active.length} active titles have a linked cover.</p>
    {coverTargets.length>0&&!running&&<button disabled={disabled} onClick={()=>void run(true)}>Find missing covers</button>}
    <span role="status">{notice}</span>
    {queue.length>0&&<details><summary>Review uncertain matches</summary>{queue.some(e=>e.reference202627===undefined)&&<button disabled={running||disabled} onClick={()=>void recheck()}>Recheck unresolved titles</button>}<ul>{queue.map(entry=><li key={entry.id}><button disabled={running||disabled} onClick={()=>review(entry)}>{entry.title}</button></li>)}</ul></details>}
  </details>;
}
