import {useMemo,useState,type MouseEvent} from 'react';
import type {AnimeEntry,AnimeProgress,AnimeCollection,AnimeWatchStatus} from '../domain/types';
import {curateHome} from '../domain/homeCuration';
import {safePoster} from '../domain/metadata';
import {TitleCover} from './CoverImage';
import {PosterImage} from './PosterImage';
import {emptyProgress,summariseProgress} from '../domain/progress';
import {detailUrl,shelfUrl,genreUrl,collectionUrl} from '../domain/libraryRoutes';
import './editorial-home.css';

type Shelf='all'|AnimeWatchStatus|'favourites';
interface Props {
 entries:AnimeEntry[];progress:Record<string,AnimeProgress>;collections:AnimeCollection[];
 onOpen:(entry:AnimeEntry)=>void;onBrowse:(shelf:Shelf)=>void;onGenre:(genre:string)=>void;onCollection:(id:string)=>void;
}
const statusLabel=(status?:AnimeWatchStatus)=>status==='watching'?'Watching':status==='completed'?'Completed':status==='paused'?'On hold':status==='dropped'?'Dropped':'Plan to watch';
function HomePoster({entry}:{entry:AnimeEntry}){
 const url=safePoster(entry.artwork?.url);const [failed,setFailed]=useState(false);
 return <span className="home-poster">{url&&!failed?<PosterImage url={url} onFailure={()=>setFailed(true)}/>:<TitleCover title={entry.title}/>}</span>;
}
export function EditorialHome({entries,progress,collections,onOpen,onBrowse,onGenre,onCollection}:Props){
 const [seed]=useState(()=>Math.floor(Math.random()*0xffffffff)||1);
 const curation=useMemo(()=>curateHome(entries,progress,collections,seed),[entries,progress,collections,seed]);
 const [loaded,setLoaded]=useState<ReadonlySet<string>>(()=>new Set());
 const [preview,setPreview]=useState<string|null>(null);
 const [failedCovers,setFailedCovers]=useState<ReadonlySet<string>>(()=>new Set());
 const candidates=curation.covered.filter(a=>!failedCovers.has(a.id+':'+a.artwork?.url)).slice(0,3);
 const visible=candidates.filter(a=>loaded.has(a.id));
 const featured=visible.find(a=>a.id===preview)??visible[Math.min(1,visible.length-1)]??curation.featured;
 const counts={all:entries.length,watching:entries.filter(a=>progress[a.id]?.status==='watching').length,planned:entries.filter(a=>(progress[a.id]?.status??'planned')==='planned').length,completed:entries.filter(a=>progress[a.id]?.status==='completed').length,favourites:entries.filter(a=>progress[a.id]?.favourite).length};
 const href=(entry:AnimeEntry)=>detailUrl(entry.id,entry.title);
 const open=(event:MouseEvent<HTMLAnchorElement>,entry:AnimeEntry)=>{if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();onOpen(entry);};
 const linkAction=(event:MouseEvent<HTMLAnchorElement>,action:()=>void)=>{if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();action();};
 const browse=(event:MouseEvent<HTMLAnchorElement>)=>linkAction(event,()=>onBrowse('all'));
 return <div className="editorial-home" aria-label="Your private anime library front page">
   <section className="anime-grand" aria-labelledby="home-heading">
    <div className="anime-grand-inner">
     <div className="anime-grand-copy">
      <p className="home-kicker">✦ &nbsp; TAIYOU'S PRIVATE LIBRARY · THE ANIME EDITION</p>
      <h1 id="home-heading" tabIndex={-1}>Where stories <em>come alive.</em></h1>
      <p className="home-tagline">A home for extraordinary worlds, unforgettable characters and every story worth remembering.</p>
      {featured&&<div className="home-featured" aria-live="polite" aria-atomic="true"><span className="home-eyebrow">{progress[featured.id]?.status==='watching'?'YOUR NEXT EPISODE':progress[featured.id]?.status==='completed'?'REDISCOVER A STORY':'FROM YOUR COLLECTION'}</span><h2>{featured.title}</h2><p className="home-feature-meta">{[featured.releaseYear,featured.genres.slice(0,2).join(' · '),statusLabel(progress[featured.id]?.status)].filter(Boolean).join(' · ')}</p>{featured.synopsis&&<p className="home-feature-synopsis">{featured.synopsis}</p>}</div>}
      <div className="home-actions"><a className="home-primary" href="/all-anime" onClick={browse}>Explore all anime <span aria-hidden="true">→</span></a>{featured&&<a className="home-secondary" href={href(featured)} onClick={e=>open(e,featured)}>{progress[featured.id]?.status==='watching'?'Continue watching':'Explore this anime'} <span aria-hidden="true">→</span></a>}</div>
     </div>
     <div className={'home-gallery home-gallery-count-'+visible.length} aria-label="Featured anime covers">
      <div className="home-halo" aria-hidden="true"/>
      {candidates.map(entry=>{const index=visible.findIndex(a=>a.id===entry.id);const url=safePoster(entry.artwork?.url);return <a key={entry.id+url} href={href(entry)} className={'home-jacket '+(index<0?'home-jacket-pending':'home-jacket-'+index)+(featured?.id===entry.id?' home-jacket-selected':'')} tabIndex={index<0?-1:0} aria-hidden={index<0||undefined} aria-label={'Featured cover for '+entry.title} onMouseEnter={()=>setPreview(entry.id)} onMouseLeave={()=>setPreview(null)} onFocus={()=>setPreview(entry.id)} onBlur={()=>setPreview(null)} onClick={e=>open(e,entry)}><PosterImage url={url!} priority onLoaded={img=>{void img.decode().then(()=>setLoaded(old=>new Set([...old,entry.id]))).catch(()=>setFailedCovers(old=>new Set([...old,entry.id+':'+url])));}} onFailure={()=>setFailedCovers(old=>new Set([...old,entry.id+':'+url]))}/></a>})}
      {visible.length===0&&<div className="home-gallery-empty" aria-hidden="true"><img src="/branding/sun-dark.webp" alt=""/><span>TAIYOU'S</span><small>ANIME LIBRARY</small></div>}
      <span className="home-gallery-caption">{entries.length} {entries.length===1?'WORLD':'WORLDS'} · YOUR COLLECTION</span>
     </div>
    </div>
    <div className="home-ledger" aria-label="Your library at a glance">{([['all','Anime in your library'],['watching','Currently watching'],['planned','Plan to watch'],['completed','Completed'],['favourites','Favourites']] as const).map(([key,label])=><a key={key} href={shelfUrl(key)} onClick={e=>linkAction(e,()=>onBrowse(key))}><strong>{counts[key]}</strong><span>{label}</span><span aria-hidden="true">→</span></a>)}</div>
   </section>
   {curation.watching.length>0&&<section className="home-desk" aria-label="Currently watching"><div className="home-section-heading"><div><span className="home-eyebrow">01 / THE WATCHLIST</span><h2>Continue your journey</h2></div><a className="home-text-link" href={shelfUrl('watching')} onClick={e=>linkAction(e,()=>onBrowse('watching'))}>View all {counts.watching} watching →</a></div><div className="home-watch-rail">{curation.watching.map(entry=>{const p=progress[entry.id]??emptyProgress(entry.id);const summary=summariseProgress(entry,p);return <a className="home-watch-card" key={entry.id} href={href(entry)} onClick={e=>open(e,entry)}><HomePoster key={entry.artwork?.url??entry.id} entry={entry}/><span><strong>{entry.title}</strong><small>{summary.watchedKnown>0?summary.watchedKnown+' episodes marked watched':'Watching · progress not recorded'}</small><span className="home-watch-link">View anime →</span></span></a>})}</div></section>}
   {curation.index.length>0&&<section className="home-journal" aria-label="The anime journal"><div className="home-journal-rule"><span>THE PERSONAL EDITION</span><span>COLLECTION NOTES &amp; INDEX</span><span>✦</span></div><header><span className="home-eyebrow">THE VIEWER'S EDITION</span><h2>Anime Journal</h2><p>Your stories, arranged for one.</p></header><div className="home-journal-columns"><div className="home-journal-index"><div className="home-section-heading"><div><span className="home-eyebrow">02 / CURATED FOR YOU</span><h3>From your shelves</h3></div><a className="home-text-link" href="/all-anime" onClick={browse}>Full catalogue →</a></div><div className="home-index-labels" aria-hidden="true"><span>NO.</span><span>ANIME</span><span>GENRE</span><span>YOUR SHELF</span></div>{curation.index.map((entry,i)=><a className="home-index-row" aria-label={'Journal entry for '+entry.title} key={entry.id} href={href(entry)} onClick={e=>open(e,entry)}><span>{String(i+1).padStart(2,'0')}</span><strong>{entry.title}</strong><small>{entry.genres[0]??'Anime'}</small><small>{statusLabel(progress[entry.id]?.status)}</small></a>)}</div><aside className="home-margin"><span className="home-eyebrow">YOUR VIEWING RECORD</span><h3>Every story counts.</h3>{([['all','Anime'],['watching','Watching'],['completed','Completed'],['favourites','Favourites']] as const).map(([key,label])=><a key={key} href={shelfUrl(key)} onClick={e=>linkAction(e,()=>onBrowse(key))}><strong>{counts[key]}</strong><span>{label}</span><span aria-hidden="true">→</span></a>)}</aside></div></section>}
   {curation.shelves.length>0&&<section className="home-shelves" aria-label="Explore collections and genres"><div className="home-section-heading"><div><span className="home-eyebrow">03 / YOUR COLLECTION</span><h2>Explore your shelves</h2></div></div><div className="home-shelf-grid">{curation.shelves.map(shelf=><a key={shelf.kind+':'+shelf.id} className="home-shelf-card" href={shelf.kind==='genre'?genreUrl(shelf.id):collectionUrl(shelf.id)} onClick={e=>linkAction(e,()=>shelf.kind==='genre'?onGenre(shelf.id):onCollection(shelf.id))}><HomePoster key={shelf.preview.artwork?.url??shelf.preview.id} entry={shelf.preview}/><span><strong>{shelf.title}</strong><small>{shelf.count} anime · {shelf.kind}</small></span><span aria-hidden="true">→</span></a>)}</div></section>}
   <section className="home-complete"><div><span className="home-eyebrow">THE COMPLETE COLLECTION</span><h2>All Anime</h2><p>{entries.length?'Every title, every world, all in one place.':'Your library is ready. Add an anime or import your workbook from Library tools.'}</p></div><a className="home-primary" href="/all-anime" onClick={browse}>Browse all {entries.length} anime →</a></section>
 </div>;
}
