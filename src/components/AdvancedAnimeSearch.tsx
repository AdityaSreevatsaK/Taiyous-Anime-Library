import {useMemo,useState,type MouseEvent} from 'react';
import type {AnimeEntry,AnimeProgress,AnimeCollection} from '../domain/types';
import {defaultAdvancedCriteria,matchesAdvancedAnime,type AdvancedCriteria} from '../domain/advancedSearch';
import {emptyProgress} from '../domain/progress';
import {ratingSummary} from '../domain/ratings';
import {detailUrl} from '../domain/libraryRoutes';
import {safePoster} from '../domain/metadata';
import {CoverImage} from './CoverImage';
import {UiIcon} from './HeaderMenu';
type Props={entries:AnimeEntry[];progress:Record<string,AnimeProgress>;collections:AnimeCollection[];nameQuery:string;onNameQueryChange:(value:string)=>void;onOpen:(entry:AnimeEntry)=>void;onClose:()=>void};
const labels={planned:'Plan to watch',watching:'Currently watching',paused:'On hold',completed:'Completed',dropped:'Dropped'};
const ratings=Array.from({length:10},(_,i)=>i+1);
const distinct=(values:string[])=>[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b));
export function AdvancedAnimeSearch({entries,progress,collections,nameQuery,onNameQueryChange,onOpen,onClose}:Props){
  const [criteria,setCriteria]=useState(defaultAdvancedCriteria);
  const [sort,setSort]=useState('title');
  const update=<K extends keyof AdvancedCriteria,>(key:K,value:AdvancedCriteria[K])=>setCriteria(prev=>({...prev,[key]:value}));
  const reset=()=>{setCriteria(defaultAdvancedCriteria());onNameQueryChange('');};
  const state=(entry:AnimeEntry)=>Object.hasOwn(progress,entry.id)?progress[entry.id]!:emptyProgress(entry.id);
  const options=useMemo(()=>{const rows=entries.map(e=>Object.hasOwn(progress,e.id)?progress[e.id]:undefined).filter((p):p is AnimeProgress=>Boolean(p));return {tags:distinct(rows.flatMap(p=>p.tags)),genres:distinct(entries.flatMap(e=>e.genres)),endings:distinct(rows.map(p=>p.ending??'')),rewatch:distinct(rows.map(p=>p.rewatchValue??''))};},[entries,progress]);
  const results=useMemo(()=>entries.filter(e=>matchesAdvancedAnime(e,Object.hasOwn(progress,e.id)?progress[e.id]:undefined,{...criteria,name:nameQuery})).sort((a,b)=>{
    const pa=Object.hasOwn(progress,a.id)?progress[a.id]:undefined,pb=Object.hasOwn(progress,b.id)?progress[b.id]:undefined;
    return (sort==='rating'?(pb?.rating??-1)-(pa?.rating??-1):sort==='recent'?(pb?.updatedAt??'').localeCompare(pa?.updatedAt??''):0)||a.title.localeCompare(b.title);
  }),[entries,progress,criteria,nameQuery,sort]);
  const open=(event:MouseEvent<HTMLAnchorElement>,entry:AnimeEntry)=>{if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();onOpen(entry);};
  return <section className="advanced-search-page" aria-label="Advanced anime search">
    <div className="advanced-search-heading"><div><span className="advanced-overline">EXPLORE YOUR COLLECTION</span><h1 id="management-heading" tabIndex={-1}><UiIcon name="settings"/>Find an anime</h1><p>Combine titles, comments, tags, ratings and watch status across your private catalogue.</p></div><a className="advanced-action" href="/all-anime" onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();onClose();}}}>← Back to catalogue</a></div>
    <div className="advanced-search-layout">
      <aside className="advanced-filter-panel" aria-label="Advanced search filters">
        <div className="advanced-panel-heading"><UiIcon name="filter"/><strong>Filters</strong><button type="button" onClick={reset}>Clear all</button></div>
        <label className="advanced-field">Anime title or alias<input aria-label="Search by anime title or alias" maxLength={200} value={nameQuery} onChange={e=>onNameQueryChange(e.target.value)} placeholder="Title or alias…"/></label>
        <label className="advanced-field">Words in my comments<input aria-label="Search personal comments" maxLength={500} value={criteria.comments} onChange={e=>update('comments',e.target.value)} placeholder="e.g. excellent romance"/></label>
        <div className="advanced-field"><strong>Personal rating (1–10)</strong><label>From<select aria-label="Minimum rating" value={criteria.minRating} onChange={e=>update('minRating',Math.min(Number(e.target.value),criteria.maxRating))}><option value={0}>Any rating</option>{ratings.map(n=><option key={n} value={n}>{ratingSummary(n)}</option>)}</select></label><label>To<select aria-label="Maximum rating" value={criteria.maxRating} onChange={e=>update('maxRating',Math.max(Number(e.target.value),criteria.minRating))}>{ratings.map(n=><option key={n} value={n}>{ratingSummary(n)}</option>)}</select></label><small>{criteria.minRating===0&&criteria.maxRating===10?'Includes unrated anime.':'Only anime with a saved rating in this range.'}</small></div>
        <label className="advanced-field">Watch status<select value={criteria.status} onChange={e=>update('status',e.target.value)}><option value="">All statuses</option>{Object.entries(labels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
        <label className="advanced-field">Genre<select value={criteria.genre} onChange={e=>update('genre',e.target.value)}><option value="">All genres</option>{options.genres.map(value=><option key={value}>{value}</option>)}</select></label>
        <label className="advanced-field">Collection<select value={criteria.collection} onChange={e=>update('collection',e.target.value)}><option value="">All collections</option>{collections.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
        <label className="advanced-field">Romance Tag<select value={criteria.romance} onChange={e=>update('romance',e.target.value)}><option value="">Any</option><option value="yes">Yes</option><option value="no">No</option><option value="unknown">Unspecified</option></select></label>
        <label className="advanced-field">Ending<select value={criteria.ending} onChange={e=>update('ending',e.target.value)}><option value="">All endings</option>{options.endings.map(value=><option key={value}>{value}</option>)}</select></label>
        <label className="advanced-field">Rewatch Value<select value={criteria.rewatch} onChange={e=>update('rewatch',e.target.value)}><option value="">All values</option>{options.rewatch.map(value=><option key={value}>{value}</option>)}</select></label>
        <fieldset className="advanced-tags"><legend>Personal tags</legend><div className="advanced-tag-options">{options.tags.length?options.tags.map(tag=><label key={tag}><input type="checkbox" checked={criteria.tags.includes(tag)} onChange={()=>setCriteria(prev=>({...prev,tags:prev.tags.includes(tag)?prev.tags.filter(t=>t!==tag):[...prev.tags,tag]}))}/>{tag}</label>):<small>No personal tags yet.</small>}</div></fieldset>
        <label className="advanced-check"><input type="checkbox" checked={criteria.favourites} onChange={e=>update('favourites',e.target.checked)}/>Favourites only</label>
        <fieldset className="advanced-match"><legend>How should filters combine?</legend><label><input type="radio" name="advanced-match" checked={criteria.mode==='all'} onChange={()=>update('mode','all')}/> Match all (intersection)</label><label><input type="radio" name="advanced-match" checked={criteria.mode==='any'} onChange={()=>update('mode','any')}/> Match any (union)</label></fieldset>
      </aside>
      <div className="advanced-result-panel"><div className="advanced-results-header"><div><span className="advanced-overline">MATCHING ANIME</span><h2 role="status">{results.length} anime found</h2></div><label>Sort by<select aria-label="Sort advanced search results" value={sort} onChange={e=>setSort(e.target.value)}><option value="title">Title A–Z</option><option value="rating">Highest rated</option><option value="recent">Recently updated</option></select></label></div><p className="advanced-mode-hint">{criteria.mode==='all'?'Title or alias must match, together with every active filter.':'Title or alias must match. Other filters may match individually.'}</p>
      {results.length?<div className="advanced-results-grid">{results.map(entry=>{const p=state(entry);return <article className="advanced-result" key={entry.id}><a className="advanced-result-cover poster" href={detailUrl(entry.id,entry.title)} aria-label={'View details for '+entry.title} onClick={e=>open(e,entry)}><CoverImage url={safePoster(entry.artwork?.url)} title={entry.title}/></a><div className="advanced-result-details"><a className="advanced-result-title" href={detailUrl(entry.id,entry.title)} onClick={e=>open(e,entry)}>{entry.title}</a><p>{entry.genres.slice(0,3).join(' · ')}</p><p>{labels[p.status]}{p.rating!==undefined?' · '+ratingSummary(p.rating):''}{p.favourite?' · Favourite':''}</p>{p.tags.length>0&&<p>{p.tags.slice(0,5).join(' · ')}</p>}{p.comment&&<p className="advanced-result-note">{p.comment.slice(0,160)}</p>}</div></article>;})}</div>:<div className="advanced-no-results"><h3>No matching anime</h3><p>Try fewer filters or Match any.</p><button type="button" className="advanced-action" onClick={reset}>Reset filters</button></div>}
      </div>
    </div>
  </section>;
}
