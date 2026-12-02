import { useEffect, useMemo, useRef, useState } from 'react';
import { entries, initialProgress, collections } from './data/catalogue';
import { episodesFor } from './domain/episodes';
import { searchCatalogue } from './domain/search';
import { emptyProgress, markEpisode, setWatchStatus, summariseProgress, updateAnnotations } from './domain/progress';
import type { AnimeEntry, AnimeProgress, AnimeWatchStatus, AnimeFormat, AnimeEpisodeKind } from './domain/types';
import { decodeLibrary, emptyLibrary, type LibrarySnapshot } from './domain/library';
import { IndexedDbLibraryRepository, RevisionConflict } from './domain/libraryRepository';
import { CloudLibraryRepository, SignInRequired, signOut } from './domain/cloudLibraryRepository';
import { addAnime, addSeason, addEpisode, renameAnime, updateSeasonAnnotation, setArchived } from './domain/catalogueCommands';
import { ImportTools, downloadBackup } from './components/ImportTools';
import { MetadataTools } from './components/MetadataTools';
import {loadReference} from './domain/animeReference';
import {ReferenceDetails} from './components/ReferenceDetails';
import {BulkMetadata} from './components/BulkMetadata';
import {safePoster,sourceUrl} from './domain/metadata';
import { CollectionManager, SeasonEditor } from './components/JournalTools';
import { setFavourite, libraryStats } from './domain/journalTools';
import './styles.css';

const statuses: AnimeWatchStatus[] = ['planned', 'watching', 'paused', 'completed', 'dropped'];
const localAllowed = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
const cloudMode = new URLSearchParams(window.location.search).get('private') === '1';
const localMode = !cloudMode && localAllowed && new URLSearchParams(window.location.search).get('local') === '1';
const persistentMode = localMode || cloudMode;
const repository = cloudMode ? new CloudLibraryRepository() : new IndexedDbLibraryRepository();
const newId = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const demoSnapshot = (): LibrarySnapshot => ({...emptyLibrary(), entries: structuredClone(entries), progress: structuredClone(initialProgress), collections: structuredClone(collections)});
const labelStatus = (s: AnimeWatchStatus) => s==='paused'?'On hold':s==='planned'?'Plan to watch':s[0]!.toUpperCase()+s.slice(1);
const formats:AnimeFormat[]=['tv','film','special','ova','ona','other'];

function progressFor(state: Record<string, AnimeProgress>, entry: AnimeEntry): AnimeProgress {
  return Object.hasOwn(state,entry.id) ? state[entry.id]! : emptyProgress(entry.id);
}

export default function App() {
  const [coverFilter,setCoverFilter]=useState('all');
  const [view,setView] = useState<'grid'|'list'>('grid');
  const [detailOpen,setDetailOpen] = useState(false);
  const [online,setOnline] = useState(navigator.onLine);
  const lastCard=useRef<HTMLButtonElement|null>(null);
  useEffect(()=>{
    const update=()=>setOnline(navigator.onLine);
    window.addEventListener('online',update); window.addEventListener('offline',update);
    return ()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};
  },[]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [genreFilter, setGenreFilter] = useState('all');
  const [snapshot, setSnapshot] = useState<LibrarySnapshot>(() => persistentMode ? emptyLibrary() : demoSnapshot());
  const [selectedId, setSelectedId] = useState(persistentMode ? '' : entries[0]?.id ?? '');
  const [tagDraft, setTagDraft] = useState(persistentMode ? '' : initialProgress[0]?.tags.join(', ') ?? '');
  const [loaded, setLoaded] = useState(!persistentMode);
  const [enriching,setEnriching]=useState(false);
  const [busy, setBusy] = useState(false);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [saveConflict,setSaveConflict]=useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [sort, setSort] = useState('title');
  const [collectionFilter, setCollectionFilter] = useState('');
  const [showArchived,setShowArchived]=useState(false);
  const [favouritesOnly,setFavouritesOnly]=useState(false);
  const [romanceFilter,setRomanceFilter]=useState('all');
  const [endingFilter,setEndingFilter]=useState('');
  const [rewatchFilter,setRewatchFilter]=useState('');
  const [manageCollections,setManageCollections]=useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const lock = useRef(false);
  const {entries: allEntries, collections: groups} = snapshot;
  const archivedIds=new Set(snapshot.archivedAnimeIds??[]);
  const activeEntries=allEntries.filter(a=>!archivedIds.has(a.id));
  const catalogue=showArchived?allEntries.filter(a=>archivedIds.has(a.id)):activeEntries;
  const progress = Object.fromEntries(snapshot.progress.map(item => [item.animeId, item]));
  const genres = [...new Set(catalogue.flatMap(entry => entry.genres))].sort();
  useEffect(() => {
    if (!persistentMode) return;
    let active = true;
    repository.load().then(s => {
      if (!active) return;
      setSnapshot(s);const first=s.entries.find(a=>!s.archivedAnimeIds?.includes(a.id));setSelectedId(first?.id??'');
      setTagDraft(s.progress.find(p => p.animeId === first?.id)?.tags.join(', ') ?? '');
      setLoaded(true);
    }).catch(e => { if (active) { setNeedsLogin(e instanceof SignInRequired); setError(e instanceof Error ? e.message : 'Library could not be loaded. Existing data has not been overwritten.'); } });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!persistentMode || !dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  // Refresh a clean journal when returning from another device or browser tab.
  useEffect(()=>{
    if(!persistentMode||!loaded||dirty||busy||enriching||saveConflict||needsLogin||!online)return;
    let active=true;
    const refresh=async()=>{
      if(document.visibilityState!=='visible'||lock.current)return;
      try {
        const latest=await repository.load();
        if(active && latest.revision>snapshot.revision){
          setSnapshot(latest);
          setTagDraft(latest.progress.find(p=>p.animeId===selectedId)?.tags.join(', ')??'');
        }
      } catch(e){if(active&&e instanceof SignInRequired)setNeedsLogin(true);}
    };
    document.addEventListener('visibilitychange',refresh);
    return ()=>{active=false;document.removeEventListener('visibilitychange',refresh);};
  },[loaded,dirty,busy,enriching,saveConflict,needsLogin,online,snapshot.revision,selectedId]);
  function apply(next: LibrarySnapshot) {
    try { setSnapshot(decodeLibrary(next)); setDirty(true); setError(''); setMessage(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Invalid change'); }
  }
  function perform(fn: () => LibrarySnapshot) {
    try { apply(fn()); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to apply change'); }
  }
  async function save() {
    if (!persistentMode || !loaded || lock.current) return;
    lock.current = true; setBusy(true); setError(''); setMessage('');
    try { setSnapshot(await repository.save(snapshot.revision, snapshot)); setDirty(false);setSaveConflict(false); setMessage(cloudMode?'Saved to private cloud.':'Saved on this device.'); }
    catch (e) { setSaveConflict(e instanceof RevisionConflict);setNeedsLogin(e instanceof SignInRequired);setError(e instanceof Error ? e.message : 'Save failed. Changes remain unsaved.'); }
    finally { lock.current = false; setBusy(false); }
  }
  useEffect(()=>{
    if(!persistentMode||!loaded||!dirty||busy||enriching||saveConflict||needsLogin||error||(cloudMode&&!online))return;
    const timer=setTimeout(()=>void save(),1800);
    return ()=>clearTimeout(timer);
  },[snapshot,loaded,dirty,busy,enriching,saveConflict,needsLogin,error,online]);
  async function reloadSaved(){
    if(lock.current)return;
    if(dirty&&!window.confirm('Replace this unsaved draft with the latest saved version? Export your draft first if you need it.'))return;
    lock.current=true;setBusy(true);setError('');
    try{
      const latest=await repository.load();
      const first=latest.entries.find(a=>!latest.archivedAnimeIds?.includes(a.id));
      setSnapshot(latest);setSelectedId(first?.id??'');setTagDraft(latest.progress.find(p=>p.animeId===first?.id)?.tags.join(', ')??'');
      setDirty(false);setSaveConflict(false);setNeedsLogin(false);setShowArchived(false);setFavouritesOnly(false);setCollectionFilter('');setStatusFilter('all');setMessage('Latest saved library loaded.');
    }catch(e){setNeedsLogin(e instanceof SignInRequired);setError(e instanceof Error?e.message:'Reload failed');}
    finally{lock.current=false;setBusy(false);}
  }
  async function logout() {
    if (!cloudMode || lock.current || (dirty && !window.confirm('Discard unsaved edits and sign out?'))) return;
    lock.current=true;setBusy(true);
    try { await signOut(); setSnapshot(emptyLibrary());setDirty(false);window.location.replace('/'); }
    catch(e){setError(e instanceof Error?e.message:'Sign-out failed');}
    finally{lock.current=false;setBusy(false);}
  }
  useEffect(()=>{
    if(!cloudMode)return;
    const restore=(e:PageTransitionEvent)=>{if(e.persisted)window.location.reload();};
    window.addEventListener('pageshow',restore);
    return ()=>window.removeEventListener('pageshow',restore);
  },[]);
  const hasReference=cloudMode&&allEntries.some(a=>a.reference202627!==undefined);
  const [metadataOpen,setMetadataOpen]=useState(false);
  const [scores,setScores]=useState<Array<number|null>>([]);
  useEffect(()=>{
    if(!hasReference)return;
    const controller=new AbortController();
    fetch('/reference/scores-2026-27.json.gz',{signal:controller.signal})
      .then(async response=>{
        if(!response.ok||!response.body)return;
        const values=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
        if(!controller.signal.aborted&&Array.isArray(values)&&values.every(v=>v===null||typeof v==='number'))setScores(values);
      }).catch(()=>{});
    return ()=>controller.abort();
  },[hasReference]);
  const needIndex=hasReference&&(metadataOpen||detailOpen||Boolean(query.trim()));
  const [reference,setReference]=useState<Awaited<ReturnType<typeof loadReference>>>();
  useEffect(()=>{let active=true;if(needIndex)loadReference().then(index=>{if(active)setReference(index);}).catch(()=>{});return ()=>{active=false;};},[needIndex]);
  const searchable=useMemo(()=>allEntries.map(entry=>{
    const row=entry.reference202627===undefined?undefined:reference?.records[entry.reference202627];
    return {...entry,aliases:[...entry.aliases,...(row?.aliases??[]),...(row?.studios??[])],releaseYear:entry.releaseYear??row?.year};
  }),[allEntries,reference]);
  const searchIds=useMemo(()=>new Set(searchCatalogue(searchable,query).map(a=>a.id)),[query,searchable]);
  const matches = catalogue.filter(a=>searchIds.has(a.id)).filter(item =>
    (coverFilter==='all'||Boolean(safePoster(item.artwork?.url))===(coverFilter==='linked')) &&
    (statusFilter === 'all' || progressFor(progress, item).status === statusFilter) &&
    (genreFilter === 'all' || item.genres.includes(genreFilter)) &&
    (!collectionFilter || progressFor(progress,item).collectionIds.includes(collectionFilter)) &&
    (!favouritesOnly || progressFor(progress,item).favourite===true) &&
    (romanceFilter==='all'||(romanceFilter==='unknown'?progressFor(progress,item).romance===undefined:progressFor(progress,item).romance===(romanceFilter==='yes'))) &&
    (!endingFilter||progressFor(progress,item).ending===endingFilter) && (!rewatchFilter||progressFor(progress,item).rewatchValue===rewatchFilter))
    .sort((a,b) => sort === 'rating' ? (progressFor(progress,b).rating ?? 0) - (progressFor(progress,a).rating ?? 0) || a.title.localeCompare(b.title)
      : sort === 'recent' ? progressFor(progress,b).updatedAt.localeCompare(progressFor(progress,a).updatedAt) || a.title.localeCompare(b.title)
      : a.title.localeCompare(b.title));
  const selected = (detailOpen?allEntries:catalogue).find(item => item.id === selectedId);
  const current = selected ? progressFor(progress, selected) : undefined;
  const summary = selected && current ? summariseProgress(selected, current) : undefined;

  function changeProgress(animeId: string, transform: (previous: AnimeProgress) => AnimeProgress) {
    const entry = catalogue.find(item => item.id === animeId);
    if (!entry) return;
    perform(() => ({...snapshot,progress:[...snapshot.progress.filter(p=>p.animeId!==animeId),transform(progressFor(progress,entry))]}));
  }
  function closeDetail(){
    setDetailOpen(false);
    requestAnimationFrame(()=>lastCard.current?.isConnected ? lastCard.current.focus() : document.getElementById('catalogue-heading')?.focus());
  }
  function choose(entry: AnimeEntry) {
    setDetailOpen(true);
    requestAnimationFrame(()=>document.getElementById('detail-heading')?.focus());
    setSelectedId(entry.id);
    setTagDraft(progressFor(progress, entry).tags.join(', '));
  }

  if (!loaded) return <main className="app"><header className="masthead"><h1>Taiyou's Anime Library</h1><p role="status">{error || 'Opening journal…'}</p>{needsLogin && <a className="journal-link" href="/api/auth/login">Sign in with Hugging Face</a>}<p><a href="/">Return to synthetic demo</a></p></header></main>;
  const metrics=libraryStats(snapshot);
  const {completed,watching,watchedTotal}=metrics;
  return <main className="app" id="main">
    <header className="masthead">
      <div className="topline">
        <span className="brand-symbol" aria-hidden="true">日</span>

        <span className="demo-pill">{cloudMode?'Private owner journal':localMode ? 'Local journal · not signed in' : 'Synthetic demo'}</span>
      </div>
      <div className="headline"><h1>Taiyou’s <em>Anime Library</em></h1></div>
      {!persistentMode && <p className="demo-access">Fictional collection · Changes reset on refresh. <a href="?private=1">Open private journal</a>{localAllowed && <> · <a href="?local=1">Open local journal</a></>}</p>}
      {!online && <p className="notice" role="status">{cloudMode?'Offline. Keep this tab open to retain unsaved edits.':'Offline'}</p>}
    </header>

    {cloudMode&&<BulkMetadata onOpen={setMetadataOpen} reference={reference} snapshot={snapshot} disabled={busy||saveConflict||needsLogin||!online} onRunning={setEnriching} review={entry=>{setShowArchived(false);choose(entry);}} checkpoint={async next=>{
      try {
        const saved=await repository.save(next.revision,next);
        setSnapshot(saved);setDirty(false);setMessage('Saved to private cloud.');return saved;
      } catch(e){setSaveConflict(e instanceof RevisionConflict);setNeedsLogin(e instanceof SignInRequired);throw e;}
    }}/>}
    <fieldset className="journal-workspace" disabled={busy||enriching}>
      <nav className="journal-navigation" aria-label="Journal views" onClick={()=>setDetailOpen(false)}>
        <button aria-pressed={!favouritesOnly&&!showArchived&&statusFilter==='all'} onClick={()=>{setShowArchived(false);setFavouritesOnly(false);setStatusFilter('all');setCollectionFilter('');}}>All anime</button>
        <button aria-pressed={!favouritesOnly&&!showArchived&&statusFilter==='watching'} onClick={()=>{setShowArchived(false);setFavouritesOnly(false);setStatusFilter('watching');setCollectionFilter('');}}>Currently watching</button>
        <button aria-pressed={!favouritesOnly&&!showArchived&&statusFilter==='planned'} onClick={()=>{setShowArchived(false);setFavouritesOnly(false);setStatusFilter('planned');setCollectionFilter('');}}>Plan to watch</button>
        <button aria-pressed={!favouritesOnly&&!showArchived&&statusFilter==='completed'} onClick={()=>{setShowArchived(false);setFavouritesOnly(false);setStatusFilter('completed');setCollectionFilter('');}}>Completed</button>
        {(['paused','dropped'] as const).map(status=><button key={status} aria-pressed={!favouritesOnly&&!showArchived&&statusFilter===status} onClick={()=>{setShowArchived(false);setFavouritesOnly(false);setStatusFilter(status);setCollectionFilter('');}}>{status==='paused'?'On hold':'Dropped'}</button>)}
        <button aria-pressed={favouritesOnly&&!showArchived} onClick={()=>{setShowArchived(false);setFavouritesOnly(v=>!v);setStatusFilter('all');setCollectionFilter('');}}>Favourites ({metrics.favourites})</button>
        <button aria-expanded={manageCollections} onClick={()=>setManageCollections(v=>!v)}>Manage collections</button>
      </nav>
      {manageCollections&&<CollectionManager snapshot={snapshot} onApply={next=>{apply(next);if(collectionFilter&&!next.collections.some(c=>c.id===collectionFilter))setCollectionFilter('');}}/>}
      <div className="journal-toolbar">
        <button className="primary-action" onClick={()=>{setShowArchived(false);setFavouritesOnly(false);setStatusFilter('all');setCollectionFilter('');setShowAdd(v=>!v);}} aria-expanded={showAdd}>+ Add anime</button>
        <details className="library-actions"><summary>Library tools</summary><div className="action-menu">
        <button aria-pressed={showArchived} onClick={()=>{setDetailOpen(false);const next=!showArchived;setShowArchived(next);setFavouritesOnly(false);setStatusFilter('all');setCollectionFilter('');const item=allEntries.find(a=>archivedIds.has(a.id)===next);setSelectedId(item?.id??'');setTagDraft(item?progressFor(progress,item).tags.join(', '):'');}}>{showArchived?'Back to library':'Archived ('+archivedIds.size+')'}</button>
        <button onClick={()=>setShowImport(v=>!v)} aria-expanded={showImport}>{persistentMode?'Import / restore':'Try sample import'}</button>
        {persistentMode && <button onClick={()=>{try{downloadBackup(snapshot);}catch(e){setError(e instanceof Error?e.message:'Export failed');}}}>Export backup</button>}
        </div></details>
        {persistentMode && <>          <button className="primary-action" disabled={!dirty} onClick={()=>void save()}>Save library</button>
          <span role="status">{busy?'Saving…':dirty?'Unsaved changes':message||'No unsaved changes'}</span>{cloudMode&&<button onClick={()=>void logout()}>Sign out</button>}</>}
      </div>
      {error && <p className="journal-error" role="alert">{error}</p>}
      {persistentMode&&(saveConflict||needsLogin)&&<div className="import-panel"><h3>Recover unsaved changes</h3><p>Your draft has not been discarded. Export it before reloading or signing in again.</p><div className="journal-toolbar"><button onClick={()=>{try{downloadBackup(snapshot);}catch(e){setError(String(e));}}}>Export unsaved draft</button><button onClick={()=>void reloadSaved()}>Reload saved library</button>{cloudMode&&needsLogin&&<button onClick={()=>{if(window.confirm('Have you exported any unsaved edits? Signing in leaves this page.'))window.location.assign('/api/auth/login');}}>Sign in again</button>}</div></div>}
      {showAdd && <form className="journal-form" onSubmit={e=>{
        e.preventDefault(); const data=new FormData(e.currentTarget);
        try {
          const total=String(data.get('total')??'');
          const next=addAnime(snapshot,{title:String(data.get('title')??''),seasonTitle:String(data.get('season')??''),format:String(data.get('format')) as AnimeFormat,total:total?Number(total):null},newId,now());
          apply(next); const item=next.entries.at(-1)!; setSelectedId(item.id);setDetailOpen(true);setTagDraft('');setShowAdd(false);
        }catch(err){setError(err instanceof Error?err.message:'Unable to add anime');}
      }}>
        <label>Anime title<input name="title" required maxLength={200}/></label>
        <label>First season<input name="season" placeholder="Season 1" maxLength={200}/></label>
        <label>Format<select name="format">{formats.map(f=><option key={f} value={f}>{f.toUpperCase()}</option>)}</select></label>
        <label>Episode total (optional)<input name="total" type="number" min="0" max="100000"/></label>
        <button className="primary-action" type="submit">Create anime</button>
      </form>}

      {showImport && <ImportTools snapshot={snapshot} localMode={persistentMode} onApply={next=>{apply(next);setShowArchived(false);setFavouritesOnly(false);setStatusFilter('all');setCollectionFilter('');const first=next.entries.find(a=>!next.archivedAnimeIds?.includes(a.id));setSelectedId(first?.id??'');setTagDraft(next.progress.find(p=>p.animeId===first?.id)?.tags.join(', ')??'');setShowImport(false);setDetailOpen(false);}}/>}
    <div className="workspace">
      <section hidden={detailOpen&&!!selected} className="catalogue" aria-labelledby="catalogue-heading">
        <div className="section-heading"><div><h2 tabIndex={-1} id="catalogue-heading">Browse your catalogue</h2></div><span className="count">{matches.length} shown</span></div>
        <div className="browse-tools">
          <div className="view-toggle" aria-label="Catalogue layout">{(['grid','list'] as const).map(mode=><button key={mode} aria-pressed={view===mode} onClick={()=>setView(mode)}>{mode==='grid'?'Grid':'List'}</button>)}</div>
          <label className="filter-search">Search titles or aliases
            <input type="search" placeholder="Find an anime…" autoComplete="off" value={query} onChange={event => setQuery(event.target.value)} />
          </label>
          <details className="filter-panel"><summary>Filters and sorting</summary><div className="filters">
          <label>Watch status
            <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
              <option value="all">All statuses</option>
              {statuses.map(status => <option value={status} key={status}>{status[0]!.toUpperCase() + status.slice(1)}</option>)}
            </select>
          </label>
          {cloudMode&&<label>Cover artwork<select value={coverFilter} onChange={e=>setCoverFilter(e.target.value)}><option value="all">All artwork</option><option value="linked">Linked cover</option><option value="missing">Missing cover</option></select></label>}
          <label>Genre
            <select value={genreFilter} onChange={event => setGenreFilter(event.target.value)}>
              <option value="all">All genres</option>
              {genres.map(genre => <option value={genre} key={genre}>{genre}</option>)}
            </select>
          </label>
          <label>Romance Tag<select value={romanceFilter} onChange={e=>setRomanceFilter(e.target.value)}><option value="all">All</option><option value="yes">Yes</option><option value="no">No</option><option value="unknown">Unspecified</option></select></label>
          <label>Ending<select value={endingFilter} onChange={e=>setEndingFilter(e.target.value)}><option value="">All endings</option>{[...new Set(snapshot.progress.map(p=>p.ending).filter(Boolean))].sort().map(v=><option key={v} value={v}>{v}</option>)}</select></label>
          <label>Rewatch Value<select value={rewatchFilter} onChange={e=>setRewatchFilter(e.target.value)}><option value="">All values</option>{[...new Set(snapshot.progress.map(p=>p.rewatchValue).filter(Boolean))].sort().map(v=><option key={v} value={v}>{v}</option>)}</select></label>
          <label>Sort by<select value={sort} onChange={e=>setSort(e.target.value)}><option value="title">Title</option><option value="rating">Rating</option><option value="recent">Recently updated</option></select></label>
          <label>Collection<select value={collectionFilter} onChange={e=>setCollectionFilter(e.target.value)}><option value="">All collections</option>{groups.map(g=><option value={g.id} key={g.id}>{g.title}</option>)}</select></label>
        </div>
        </details></div>
        {matches.length ? <ul className={'cards cards-'+view}>
          {matches.map((item) => {
            const state = progressFor(progress, item);
            const row=item.reference202627===undefined?undefined:reference?.records[item.reference202627];
            const posterTheme=item.id==='anime:azure-archive'?0:item.id==='anime:clockwork-garden'?1:item.id==='anime:amber-journey'?2:Array.from(item.title).reduce((sum,c)=>sum+c.charCodeAt(0),0)%3;
            const providerScore=item.metadataSources?.at(-1)?.communityRating??row?.score??(item.reference202627===undefined?undefined:scores[item.reference202627]??undefined);

            return <li key={item.id}>
              <button type="button" className="series-card"
                aria-label={'Open '+item.title+' · '+labelStatus(state.status)+(state.favourite?' · Favourite':'')+(state.rating?' · My rating '+state.rating:'')+(providerScore!==undefined?' · Community '+providerScore:'')} onClick={event => {lastCard.current=event.currentTarget;choose(item);}}>
                <span aria-hidden="true" className={'poster poster-' + posterTheme}>
                  {cloudMode&&safePoster(item.artwork?.url)?<img key={item.artwork?.url} className="cover-image" src={safePoster(item.artwork?.url)} alt="" loading="lazy" referrerPolicy="no-referrer" onError={e=>e.currentTarget.hidden=true}/>:null}
                </span>
                <span className="series-copy">
                  <span className="series-title">{item.title}</span>
                  <span className="series-meta">{item.genres.join(' · ')}</span>{providerScore!==undefined&&<span className="series-meta">Community {providerScore}/10</span>}
                  <span className="series-foot"><span className="status-chip">{labelStatus(state.status)}</span>
                    {state.favourite&&<span className="gold-text" aria-label="Favourite">★</span>}{state.rating!==undefined&&<span className="gold-text">My {state.rating}/10</span>}
                  </span>
                </span>
                <span className="card-chevron" aria-hidden="true">›</span>
              </button>
            </li>;
          })}
        </ul> : <p className="empty" role="status">No anime match those filters. Try a different title, genre or status.</p>}
      </section>

      <section hidden={!detailOpen||!selected} className="detail" aria-labelledby="detail-heading">
        {detailOpen && selected && current && summary ? <>
          <button className="archive-action" onClick={closeDetail}>← Back to catalogue</button>
          <div className="detail-top">
            <p className="eyebrow">SERIES JOURNAL</p>
            <h2 tabIndex={-1} id="detail-heading">{selected.title}</h2>
            {cloudMode&&safePoster(selected.artwork?.url)&&<img key={selected.artwork?.url} className="detail-cover" src={safePoster(selected.artwork?.url)} alt={selected.title+' cover'} referrerPolicy="no-referrer" onError={e=>e.currentTarget.hidden=true}/>}
            {selected.metadataSources?.at(-1)&&<p className="season-note"><a href={sourceUrl(selected.metadataSources.at(-1)!.externalId)} target="_blank" rel="noreferrer">TVmaze</a> · {selected.metadataSources.at(-1)!.communityRating??'Unrated'} community score · {selected.metadataSources.at(-1)!.listedEpisodeCount??'Unknown'} listed episodes (not watched)</p>}
            {selected.metadataSources?.at(-1)?.seasonCounts?.map(s=><p className="season-note" key={s.season}>Provider season {s.season}: {s.episodes} listed episodes</p>)}
            <p className="aliases">{selected.aliases.join(' · ')}</p>
            <p className="synopsis">{selected.synopsis}</p>
            <div className="genre-tags">{selected.genres.map(genre => <span key={genre}>{genre}</span>)}</div>
          </div>
          <form className="compact-form" key={selected.id+'-rename'} onSubmit={e=>{e.preventDefault();const d=new FormData(e.currentTarget);perform(()=>renameAnime(snapshot,selected.id,String(d.get('rename')??'')));}}>
            <label>Franchise title<input name="rename" defaultValue={selected.title} required maxLength={200}/></label><button type="submit">Rename</button>
          </form>
          <button className="archive-action favourite-action" aria-pressed={current.favourite===true} onClick={()=>perform(()=>setFavourite(snapshot,selected.id,!current.favourite,now()))}>{current.favourite?'Remove from favourites':'Add to favourites'}</button>
          {cloudMode&&<ReferenceDetails key={selected.id+String(selected.metadataSources?.at(-1)?.externalId)} entry={selected} finishReview={()=>apply({...snapshot,entries:snapshot.entries.map(a=>a.id===selected.id?{...a,needsMetadataReview:false}:a)})} link={id=>apply({...snapshot,entries:snapshot.entries.map(a=>a.id===selected.id?{...a,reference202627:id,needsMetadataReview:false}:a)})}/>}
          <MetadataTools key={selected.id} snapshot={snapshot} anime={selected} cloudMode={cloudMode} onApply={apply}/>
          <button className="archive-action" onClick={()=>{setDetailOpen(false);perform(()=>setArchived(snapshot,selected.id,!showArchived));const next=catalogue.find(a=>a.id!==selected.id);setSelectedId(next?.id??'');setTagDraft(next?progressFor(progress,next).tags.join(', '):'');}}>{showArchived?'Restore to library':'Move to archive'}</button>
          <div className="stats" aria-label="Viewing progress">
            <div><strong>{summary.watchedKnown}</strong><span>episodes watched</span></div>
            <div><strong>{summary.listedEpisodes}</strong><span>listed episodes</span></div>
            <div><strong>{summary.expectedRegular ?? '?'}</strong><span>regular episode total</span></div>
          </div>
          <div className="status-section">
            <label htmlFor="watch-status">Watching status</label>
            <select id="watch-status" value={current.status} onChange={event => changeProgress(selected.id, state => setWatchStatus(state, event.target.value as AnimeWatchStatus, new Date().toISOString()))}>
              {statuses.map(status => <option key={status} value={status}>{status[0]!.toUpperCase() + status.slice(1)}</option>)}
            </select>
          </div>
          <div className="episodes-heading">
            <h3>Seasons & episodes</h3>
            <p>Tick only the episodes you have watched. Specials and re-releases have their own IDs.</p>
          </div>
          <div className="seasons" key={selected.id}>
            {selected.seasons.map((season, index) => {
              const seasonEpisodes = episodesFor({ ...selected, seasons: [season] });
              const watched = seasonEpisodes.filter(ep => current.watchedEpisodeIds.includes(ep.id)).length;
              const annotation = snapshot.seasonAnnotations.find(a=>a.seasonId===season.id) ?? {animeId:selected.id,seasonId:season.id,status:'planned' as AnimeWatchStatus};
              return <details key={season.id} open={index === 0 ? true : undefined}>
                <summary><span>{season.title}{season.format&&<small className="format-chip"> {season.format.toUpperCase()}</small>}</span><span className="season-count">{watched}/{seasonEpisodes.length} listed <span aria-hidden="true">⌄</span></span></summary>
                <div className="season-annotations">
                  <label>Season status<select aria-label={season.title+' status'} value={annotation.status} onChange={e=>perform(()=>updateSeasonAnnotation(snapshot,{...annotation,status:e.target.value as AnimeWatchStatus}))}>{statuses.map(s=><option key={s} value={s}>{labelStatus(s)}</option>)}</select></label>
                  <label>Season rating<select aria-label={season.title+' rating'} value={annotation.rating??''} onChange={e=>perform(()=>updateSeasonAnnotation(snapshot,{...annotation,rating:e.target.value?Number(e.target.value):undefined}))}><option value="">Unrated</option>{Array.from({length:10},(_,i)=><option key={i+1} value={i+1}>{i+1}/10</option>)}</select></label>
                </div>
                <SeasonEditor key={season.id} snapshot={snapshot} animeId={selected.id} season={season} onApply={apply}/>
                {seasonEpisodes.length ? <ul className="episode-list">{seasonEpisodes.map(episode => {
                  const checked = current.watchedEpisodeIds.includes(episode.id);
                  return <li key={episode.id} className={checked ? 'watched' : ''}>
                    <label className="episode-row"><input type="checkbox" checked={checked}
                      onChange={event => changeProgress(selected.id, state => markEpisode(state, selected, episode.id, event.target.checked, new Date().toISOString()))} />
                      <span className="episode-title"><strong>{episode.title}</strong><small>
                        {episode.kind === 'regular' ? 'Episode' : episode.kind.toUpperCase()}
                        {episode.episodeNumber !== undefined ? ' ' + episode.episodeNumber : ''}
                        {episode.editionOfEpisodeId ? ' · Re-release' : ''}
                      </small></span>
                      <span className="watched-label">{checked ? 'Watched' : 'Unwatched'}</span>
                    </label>
                  </li>;
                })}</ul> : <p className="season-empty">Episodes have not yet been listed. The total may be unknown.</p>}
                <form className="compact-form season-form" onSubmit={e=>{e.preventDefault();const form=e.currentTarget,d=new FormData(form);const number=String(d.get('number')??'');perform(()=>addEpisode(snapshot,selected.id,season.id,String(d.get('episode')??''),number?Number(number):undefined,newId,String(d.get('kind')) as AnimeEpisodeKind));form.reset();}}>
                  <label>Episode title<input name="episode" required maxLength={200}/></label><label>Number<input name="number" type="number" min="0"/></label><label>Kind<select name="kind"><option value="regular">Episode</option><option value="special">Special</option><option value="ova">OVA</option></select></label><button type="submit">Add episode</button>
                </form>
                {season.regularEpisodeTotal === null ? <p className="season-note">Regular episode total not yet confirmed.</p> : null}
              </details>;
            })}
          </div>
          <form className="compact-form" key={selected.id+'-season'} onSubmit={e=>{e.preventDefault();const form=e.currentTarget,d=new FormData(form),total=String(d.get('total')??'');perform(()=>addSeason(snapshot,selected.id,String(d.get('season')??''),total?Number(total):null,newId,String(d.get('format')) as AnimeFormat));form.reset();}}>
            <label>New season<input name="season" required maxLength={200}/></label><label>Format<select name="format">{formats.map(f=><option key={f} value={f}>{f.toUpperCase()}</option>)}</select></label><label>Episode total<input name="total" type="number" min="0" max="100000"/></label><button type="submit">Add season</button>
          </form>
          <div className="notes-section">
            <h3>Personal notes</h3>
            <div className="notes-grid">
              <label>My rating
                <select aria-label="My rating" value={current.rating ?? ''} onChange={event => changeProgress(selected.id, state => updateAnnotations(state, { rating: event.target.value ? Number(event.target.value) : null }, new Date().toISOString()))}>
                  <option value="">Unrated</option>
                  {Array.from({ length: 10 }, (_, index) => index + 1).map(rating => <option key={rating} value={rating}>{rating}/10</option>)}
                </select>
              </label>
              <label>Rewatch Value<input value={current.rewatchValue??''} maxLength={4096} onChange={e=>changeProgress(selected.id,p=>({...p,rewatchValue:e.target.value||undefined,updatedAt:now()}))}/></label>
              <label>Ending<input value={current.ending??''} maxLength={4096} onChange={e=>changeProgress(selected.id,p=>({...p,ending:e.target.value||undefined,updatedAt:now()}))}/></label>
              <label>Romance Tag<select aria-label="Edit Romance Tag" value={current.romance===undefined?'':current.romance?'yes':'no'} onChange={e=>changeProgress(selected.id,p=>({...p,romance:e.target.value===''?undefined:e.target.value==='yes',romanceSource:undefined,updatedAt:now()}))}><option value="">Unspecified</option><option value="yes">Yes</option><option value="no">No</option></select></label>
              {current.romanceSource&&<p className="season-note">Original romance value: {current.romanceSource}</p>}
              <label>Personal Opinion
                <textarea aria-label="Comment" rows={3} maxLength={2000} value={current.comment ?? ''} onChange={event => changeProgress(selected.id, state => updateAnnotations(state, { comment: event.target.value }, new Date().toISOString()))} placeholder="Your thoughts on this story…" />
              </label>
              <div className="tags-editor">
                <label htmlFor="tags">Personal tags (comma-separated)</label>
                <div className="tags-row"><input id="tags" value={tagDraft} maxLength={250} onChange={event => setTagDraft(event.target.value)} />
                  <button type="button" className="save-tags" onClick={() => changeProgress(selected.id, state => updateAnnotations(state, { tags: tagDraft.split(',') }, new Date().toISOString()))}>Save tags</button></div>
              </div>
              <fieldset className="collections">
                <legend>Collections</legend>
                {groups.map(collection => <label key={collection.id}>
                  <input type="checkbox" checked={current.collectionIds.includes(collection.id)}
                    onChange={event => changeProgress(selected.id, state => updateAnnotations(state, { collectionIds: event.target.checked
                      ? [...state.collectionIds, collection.id] : state.collectionIds.filter(id => id !== collection.id) }, new Date().toISOString()))} />
                  {collection.parentId ? '↳ ' : ''}{collection.title}
                </label>)}
              </fieldset>
              <form className="compact-form collection-form" onSubmit={e=>{e.preventDefault();const form=e.currentTarget,d=new FormData(form);perform(()=>({...snapshot,collections:[...snapshot.collections,{id:newId(),title:String(d.get('collection')??'').trim()}]}));form.reset();}}>
                <label>New collection<input name="collection" required maxLength={200}/></label><button type="submit">Create collection</button>
              </form>
            </div>
          </div>
        </> : <p className="empty">Select a series to explore its episodes.</p>}
      </section>
    </div>
      <div className="journal-dashboard" aria-label="Library statistics">
        <div><strong>{activeEntries.length}</strong><span>Franchises</span></div>
        <div><strong>{watching}</strong><span>Watching</span></div>
        <div><strong>{completed}</strong><span>Completed</span></div>
        <div><strong>{watchedTotal}</strong><span>Episodes watched</span></div>
      </div>
      <details className="journal-statistics"><summary>Detailed viewing statistics</summary>
        <dl>{[['Plan to watch',metrics.planned],['On hold',metrics.paused],['Dropped',metrics.dropped],['Rated franchises',metrics.rated],['Mean personal rating',metrics.averageRating===null?'Unrated':metrics.averageRating.toFixed(1)+'/10'],['Known runtime watched',metrics.knownMinutes+' min'],['Watched episodes with unknown runtime',metrics.unknownRuntime]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </details>
    </fieldset>
    <footer>{cloudMode?'Private owner journal · Authenticated cloud storage':localMode?'Local development journal · Manual device saves · No cloud connection':'Standalone anime tracker prototype · Local-only synthetic data · No external services connected'}</footer>
  </main>;
}