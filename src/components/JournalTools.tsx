import { useState } from 'react';
import type { LibrarySnapshot } from '../domain/library';
import type { AnimeSeason,AnimeFormat,AnimeEpisodeKind } from '../domain/types';
import { saveCollection,removeCollection,editSeason,editEpisode,generateEpisodes } from '../domain/journalTools';
type Apply=(s:LibrarySnapshot)=>void;
const formats:AnimeFormat[]=['tv','film','special','ova','ona','other'];
const kinds:AnimeEpisodeKind[]=['regular','special','ova'];
export function CollectionManager({snapshot,onApply}:{snapshot:LibrarySnapshot;onApply:Apply}){
  const [error,setError]=useState('');
  const [selected,setSelected]=useState('');
  const collection=snapshot.collections.find(c=>c.id===selected);
  function run(fn:()=>LibrarySnapshot){try{onApply(fn());setError('');}catch(e){setError(e instanceof Error?e.message:'Collection change failed');}}
  return <section className="import-panel" aria-label="Collection management">
    <h2>Manage collections</h2>
    <label className="sheet-picker">Select collection<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Create new collection</option>{snapshot.collections.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
    <form className="compact-form" key={collection?.id??'new'} onSubmit={e=>{
      e.preventDefault();const d=new FormData(e.currentTarget);const parent=String(d.get('parent')??'');
      run(()=>saveCollection(snapshot,collection?.id??crypto.randomUUID(),String(d.get('title')??''),parent||undefined));
    }}>
      <label>Collection name<input name="title" defaultValue={collection?.title??''} required maxLength={200}/></label>
      <label>Parent collection<select name="parent" defaultValue={collection?.parentId??''}><option value="">None</option>{snapshot.collections.filter(c=>c.id!==collection?.id).map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
      <button type="submit">{collection?'Save collection':'Add collection'}</button>
    </form>
    {collection&&<button onClick={()=>{if(window.confirm('Delete this collection and its memberships? Anime and watch history remain intact; child collections move up one level.')){run(()=>removeCollection(snapshot,collection.id));setSelected('');}}}>Delete collection</button>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
export function SeasonEditor({snapshot,animeId,season,onApply}:{snapshot:LibrarySnapshot;animeId:string;season:AnimeSeason;onApply:Apply}){
  const [error,setError]=useState('');
  const [selected,setSelected]=useState('');
  const episode=season.episodes.find(e=>e.id===selected);
  function run(fn:()=>LibrarySnapshot){try{onApply(fn());setError('');}catch(e){setError(e instanceof Error?e.message:'Edit failed');}}
  return <details className="season-editor"><summary>Edit season and episode details</summary>
    <form key={JSON.stringify([season.title,season.format,season.regularEpisodeTotal])} className="compact-form" onSubmit={e=>{e.preventDefault();const d=new FormData(e.currentTarget),total=String(d.get('total')??''),format=String(d.get('format')??'');run(()=>editSeason(snapshot,animeId,season.id,String(d.get('title')??''),format?format as AnimeFormat:undefined,total?Number(total):null));}}>
      <label>Season title<input name="title" defaultValue={season.title} required maxLength={200}/></label>
      <label>Season format<select name="format" defaultValue={season.format??''}><option value="">Unspecified</option>{formats.map(f=><option key={f} value={f}>{f.toUpperCase()}</option>)}</select></label>
      <label>Known regular episode total<input name="total" type="number" min="0" max="100000" defaultValue={season.regularEpisodeTotal??''}/></label>
      <button type="submit">Save season details</button>
    </form>
    <form className="compact-form" onSubmit={e=>{e.preventDefault();const d=new FormData(e.currentTarget),n=Number(d.get('count'));if(window.confirm('Create missing numbered episode placeholders only? Existing episodes and watch history will be preserved.'))run(()=>generateEpisodes(snapshot,animeId,season.id,n,()=>crypto.randomUUID()));}}>
      <label>Generate episodes 1 through<input name="count" type="number" min="1" max="500" required defaultValue={season.regularEpisodeTotal&&season.regularEpisodeTotal<=500?season.regularEpisodeTotal:''}/></label>
      <button type="submit">Generate missing episodes</button>
    </form>
    {!!season.episodes.length&&<label className="sheet-picker">Choose episode to edit<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Select episode</option>{season.episodes.map(ep=><option key={ep.id} value={ep.id}>{ep.episodeNumber??'?'} · {ep.title}</option>)}</select></label>}
    {episode&&<form className="compact-form" key={episode.id} onSubmit={e=>{e.preventDefault();const d=new FormData(e.currentTarget),n=String(d.get('number')??''),runtime=String(d.get('runtime')??'');run(()=>editEpisode(snapshot,animeId,season.id,episode.id,{title:String(d.get('title')??''),episodeNumber:n?Number(n):undefined,kind:String(d.get('kind')) as AnimeEpisodeKind,runtimeMinutes:runtime?Number(runtime):undefined}));}}>
      <label>Edit episode title<input name="title" defaultValue={episode.title} required maxLength={200}/></label>
      <label>Episode number<input name="number" type="number" min="0" defaultValue={episode.episodeNumber??''}/></label>
      <label>Episode kind<select name="kind" defaultValue={episode.kind}>{kinds.map(k=><option key={k} value={k}>{k}</option>)}</select></label>
      <label>Runtime minutes<input name="runtime" type="number" min="1" max="1440" defaultValue={episode.runtimeMinutes??''}/></label>
      <button type="submit">Save episode details</button>
    </form>}
    {error&&<p role="alert">{error}</p>}
  </details>;
}
