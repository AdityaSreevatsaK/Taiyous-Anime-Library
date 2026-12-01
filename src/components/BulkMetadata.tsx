import {useEffect,useRef,useState} from 'react';
import {applyMetadata,exactCandidate,sourceUrl,type MetadataCandidate} from '../domain/metadata';
import {searchMetadata,detailMetadata} from '../domain/metadataClient';
import {exportLibrary,type LibrarySnapshot} from '../domain/library';
type Result={id:string;title:string;candidate?:MetadataCandidate;message:string};
export function BulkMetadata({snapshot,onApply}:{snapshot:LibrarySnapshot;onApply:(s:LibrarySnapshot)=>void}){
  const [busy,setBusy]=useState(false),[results,setResults]=useState<Result[]>([]),[skipped,setSkipped]=useState<string[]>([]),[notice,setNotice]=useState('');
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>controller.current?.abort(),[]);
  const remaining=snapshot.entries.filter(a=>!snapshot.archivedAnimeIds?.includes(a.id)&&!a.metadataSources?.some(s=>s.listedEpisodeCount!==undefined)&&!skipped.includes(a.id));
  async function lookup(){
    if(controller.current)return;
    const ac=new AbortController();controller.current=ac;setBusy(true);setNotice('');setResults([]);
    const batch=remaining.slice(0,5),found:Result[]=[];
    try{
      for(const a of batch){
        const matches=await searchMetadata(a.title,ac.signal);
        const match=exactCandidate([a.title,...a.aliases],matches);
        if(!match){found.push({id:a.id,title:a.title,message:'No unique exact Japanese-language match. Review individually.'});continue;}
        const candidate=await detailMetadata(match.externalId,ac.signal);
        found.push({id:a.id,title:a.title,candidate,message:'Ready for review'});
      }
    }catch(e){if(!ac.signal.aborted)setNotice(e instanceof Error?e.message:'Lookup interrupted');}
    finally{if(!ac.signal.aborted){setResults(found);setBusy(false);}controller.current=null;}
  }
  function apply(){
    try{
      let next=snapshot;const skippedIds:string[]=[];
      for(const r of results){
        const current=next.entries.find(a=>a.id===r.id);
        if(!current||current.title!==r.title||next.archivedAnimeIds?.includes(r.id))throw new Error('Catalogue changed; repeat lookup.');
        if(r.candidate)next=applyMetadata(next,r.id,r.candidate,new Date().toISOString());else skippedIds.push(r.id);
      }
      exportLibrary(next);onApply(next);setSkipped(old=>[...old,...skippedIds]);setResults([]);setNotice('Reviewed batch applied to draft. Save library before leaving. Unmatched titles can be reviewed individually.');
    }catch(e){setNotice(e instanceof Error?e.message:'Batch not applied');}
  }
  return <details className="metadata-panel"><summary>Enrich library metadata</summary><p>Search TVmaze in batches of up to five titles. Only unique exact Japanese-language matches are proposed; review before applying. Only anime titles and provider IDs are sent. Covers load directly from TVmaze.</p><p>{remaining.length} eligible titles; {skipped.length} skipped this session.</p>
  <button disabled={busy||!!results.length||!remaining.length} onClick={()=>void lookup()}>{busy?'Searching…':'Look up next five titles'}</button>
  {results.length>0&&<><ul className="metadata-results">{results.map(r=><li key={r.id}><strong>{r.title}</strong>{r.candidate?<span><a href={sourceUrl(r.candidate.externalId)} target="_blank" rel="noreferrer">{r.candidate.title}</a> · {r.candidate.communityRating??'Unrated'} · {r.candidate.listedEpisodeCount} listed episodes</span>:<span>{r.message}</span>}</li>)}</ul><button onClick={apply}>Apply reviewed batch</button><button onClick={()=>{setResults([]);}}>Discard batch</button></>}
  {notice&&<p role="status">{notice}</p>}{skipped.length>0&&<button disabled={busy||!!results.length} onClick={()=>setSkipped([])}>Retry skipped titles</button>}
  </details>;
}
