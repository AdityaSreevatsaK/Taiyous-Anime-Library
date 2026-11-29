import { useState } from 'react';
import { editMetadata } from '../domain/catalogueCommands';
import { applyMetadata,sourceUrl,type MetadataCandidate } from '../domain/metadata';
import type { LibrarySnapshot } from '../domain/library';
import type { AnimeEntry } from '../domain/types';
export function MetadataTools({snapshot,anime,cloudMode,onApply}:{snapshot:LibrarySnapshot;anime:AnimeEntry;cloudMode:boolean;onApply:(s:LibrarySnapshot)=>void}){
  const [matches,setMatches]=useState<MetadataCandidate[]>([]);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  async function lookup(query:string){
    setBusy(true);setNotice('');setMatches([]);
    try{
      const response=await fetch('/api/metadata/search',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({query})});
      if(!response.ok)throw new Error(response.status===429?'Provider rate limit. Try again shortly.':'Metadata search unavailable.');
      const value=await response.json() as {results:MetadataCandidate[]};
      setMatches(value.results);if(!value.results.length)setNotice('No matching animated shows. Manual entry remains available.');
    }catch(e){setNotice(e instanceof Error?e.message:'Metadata unavailable');}
    finally{setBusy(false);}
  }
  return <details className="metadata-panel">
    <summary>Catalogue metadata</summary>
    <form key={JSON.stringify([anime.releaseYear,anime.genres,anime.aliases,anime.synopsis])} className="compact-form metadata-fields" onSubmit={e=>{
      e.preventDefault();const d=new FormData(e.currentTarget);const year=String(d.get('year')??'');
      const list=(name:string)=>String(d.get(name)??'').split(',').map(s=>s.trim()).filter(Boolean);
      try{onApply(editMetadata(snapshot,anime.id,{aliases:list('aliases'),genres:list('genres'),synopsis:String(d.get('synopsis')??''),releaseYear:year?Number(year):undefined}));setNotice('Metadata updated in draft.');}
      catch(err){setNotice(err instanceof Error?err.message:'Metadata update failed');}
    }}>
      <label>Release year<input name="year" type="number" min="1800" max="2200" defaultValue={anime.releaseYear??''}/></label>
      <label>Aliases<input name="aliases" defaultValue={anime.aliases.join(', ')} maxLength={2000}/></label>
      <label>Genres<input name="genres" defaultValue={anime.genres.join(', ')} maxLength={1000}/></label>
      <label>Synopsis<textarea name="synopsis" defaultValue={anime.synopsis} maxLength={20000} rows={3}/></label>
      <button type="submit">Save metadata</button>
    </form>
    {cloudMode&&<>
      <p>Search sends only the title you enter to TVmaze. Confirm the match; only missing year and genres are filled.</p>
      <form className="compact-form" onSubmit={e=>{e.preventDefault();void lookup(String(new FormData(e.currentTarget).get('query')??''));}}>
        <label>Metadata search title<input name="query" defaultValue={anime.title} required maxLength={200}/></label>
        <button disabled={busy} type="submit">{busy?'Searching…':'Search TVmaze'}</button>
      </form>
      <ul className="metadata-results">{matches.map(m=><li key={m.externalId}><a href={sourceUrl(m.externalId)} target="_blank" rel="noreferrer">{m.title}</a><span>{[m.releaseYear,m.language,...m.genres].filter(Boolean).join(' · ')}</span>
        <button onClick={()=>{try{onApply(applyMetadata(snapshot,anime.id,m,new Date().toISOString()));setMatches([]);setNotice('Source linked and missing metadata filled.');}catch(e){setNotice(String(e));}}}>Confirm match</button></li>)}</ul>
    </>}
    {!!anime.metadataSources?.length&&<p className="metadata-credit">Metadata source: {anime.metadataSources.map(s=><a key={s.externalId} href={sourceUrl(s.externalId)} target="_blank" rel="noreferrer">TVmaze #{s.externalId} </a>)} · <a href="https://www.tvmaze.com/api#licensing" target="_blank" rel="noreferrer">CC BY-SA</a>. Provider-derived data retain their licence; personal annotations are separate.</p>}
    {notice&&<p role="status">{notice}</p>}
  </details>;
}
