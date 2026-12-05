import {displayScore} from '../domain/displayScore';
import {useDeferredValue,useEffect,useMemo,useState} from 'react';
import {loadReference} from '../domain/animeReference';
import {detailMetadata} from '../domain/metadataClient';
import type {MetadataCandidate} from '../domain/metadata';
import type {AnimeEntry} from '../domain/types';

export function ReferenceDetails({entry,link,finishReview}:{entry:AnimeEntry;link:(id:number)=>void;finishReview:()=>void}){
  const [index,setIndex]=useState<Awaited<ReturnType<typeof loadReference>>>();
  const [query,setQuery]=useState(entry.title);
  const [notice,setNotice]=useState('');
  const [guide,setGuide]=useState<MetadataCandidate['episodeGuide']>();
  const [loading,setLoading]=useState(false);
  useEffect(()=>{let active=true;loadReference().then(i=>{if(active)setIndex(i);}).catch(e=>{if(active)setNotice(String(e));});return ()=>{active=false;};},[]);
  const record=entry.reference202627!==undefined?index?.records[entry.reference202627]:undefined;
  const [open,setOpen]=useState(entry.needsMetadataReview===true);
  const deferredQuery=useDeferredValue(query);
  const candidates=useMemo(()=>open&&index?index.suggest(deferredQuery):[],[open,index,deferredQuery]);
  const source=entry.metadataSources?.at(-1);
  return <section className="metadata-panel"><h3>Anime reference</h3>
    {record&&<><p>{[record.format,record.year,record.episodes?record.episodes+' episodes':null,displayScore(record.score)!==undefined?'Community '+displayScore(record.score)+'/10':null,...record.studios].filter(Boolean).join(' · ')}</p>
      {record.related.length>0&&<details><summary>Related titles ({record.related.length})</summary><ul>{record.related.map(id=>{const r=index!.records[id]!;return <li key={id}>{r.title} · {r.format} {r.year}</li>;})}</ul></details>}</>}
    <details open={open} onToggle={e=>setOpen(e.currentTarget.open)}><summary>{record?'Change reference match':'Find reference match'}</summary>
      <label>Title or alternative name <input value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <ul className="metadata-results">{candidates.map(r=><li key={r.id}><span>{r.title} · {[r.format,r.year,r.episodes?r.episodes+' episodes':null,r.studios.join(', ')].filter(Boolean).join(' · ')}</span><button onClick={()=>link(r.id)}>Use match</button></li>)}</ul>
      {index&&!candidates.length&&<p>No matches. Try another title.</p>}</details>
    {entry.needsMetadataReview&&<button onClick={finishReview}>Finish review with current metadata</button>}
    {source&&<details><summary>Provider episode guide</summary><button disabled={loading} onClick={async()=>{setLoading(true);try{setGuide((await detailMetadata(source.externalId)).episodeGuide);setNotice('');}catch(e){setNotice(String(e));}finally{setLoading(false);}}}>{loading?'Loading…':'Load episode titles and dates'}</button>
      {guide&&<ol>{guide.map((e,i)=><li key={i}>S{e.season} · {e.title} {e.date&&' · '+e.date}</li>)}</ol>}</details>}
    <p><a href="https://github.com/manami-project/anime-offline-database/releases/tag/2026-27">Anime Offline Database · July 2026 edition</a> · <a href="https://github.com/manami-project/anime-offline-database/blob/2026-27/LICENSE">ODbL / DbCL</a></p>
    {notice&&<p role="status">{notice}</p>}</section>;
}
