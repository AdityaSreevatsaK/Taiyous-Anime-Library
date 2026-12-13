import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { entries, initialProgress, collections } from './data/catalogue';
import { episodesFor } from './domain/episodes';
import { searchCatalogue } from './domain/search';
import { emptyProgress, markEpisode, setWatchStatus, summariseProgress, updateAnnotations } from './domain/progress';
import type { AnimeEntry, AnimeProgress, AnimeWatchStatus, AnimeFormat, AnimeEpisodeKind } from './domain/types';
import { decodeLibrary, emptyLibrary, type LibrarySnapshot } from './domain/library';
import { IndexedDbLibraryRepository, RevisionConflict } from './domain/libraryRepository';
import { CloudLibraryRepository, SignInRequired, signOut } from './domain/cloudLibraryRepository';
import {saveReconciled} from './domain/reconcileLibrary';
import { addAnime, addSeason, addEpisode, renameAnime, updateSeasonAnnotation, setArchived } from './domain/catalogueCommands';
import { ImportTools, downloadBackup } from './components/ImportTools';
import { MetadataTools } from './components/MetadataTools';
import {loadReference} from './domain/animeReference';
import {ReferenceDetails} from './components/ReferenceDetails';
import {BulkMetadata} from './components/BulkMetadata';
import {safePoster,sourceUrl} from './domain/metadata';
import { CollectionManager, SeasonEditor } from './components/JournalTools';
import { setFavourite, libraryStats } from './domain/journalTools';
import { CoverImage } from './components/CoverImage';
import {PosterImage} from './components/PosterImage';
import { animeRoute, readAnimeRoute } from './domain/animeRoutes';
import {catalogueUrl,readCatalogueView,defaultCatalogueView,shelfView,shelfUrl,genreUrl,detailUrl,isCataloguePath,type CatalogueView,type Shelf} from './domain/libraryRoutes';
import {journalMode,pendingSignIn,rememberSignIn,clearSignIn,autoSignInAllowed,signedInRoute} from './domain/journalEntry';
import {EditorialHome} from './components/EditorialHome';
import {displayScore} from './domain/displayScore';
import {HeaderMenu,UiIcon} from './components/HeaderMenu';
import {seasonGuide,seasonCount} from './domain/seasonGuide';
import {SeasonGuidePanel} from './components/SeasonGuide';
import './styles.css';
import './scroll-spine.css';

const statuses: AnimeWatchStatus[] = ['planned', 'watching', 'paused', 'completed', 'dropped'];
const mode=journalMode(window.location.hostname,window.location.search,import.meta.env.DEV);
const cloudMode=mode==='cloud';
const localMode=mode==='local';
function startSignIn(automatic=false){
  // If browser storage is blocked, retain the manual sign-in link instead of risking a redirect loop.
  let remembered=false;
  try {remembered=rememberSignIn(window.sessionStorage,window.location.hash,Date.now(),window.location.pathname);}catch{/* storage unavailable */}
  if(!automatic||remembered)window.location.assign('/api/auth/login');
}
function restoreSignedInRoute(){
  let attempt:ReturnType<typeof pendingSignIn>;
  try{attempt=pendingSignIn(window.sessionStorage);clearSignIn(window.sessionStorage);}catch{/* storage unavailable */}
  const target=signedInRoute(window.location.search,window.location.hash,attempt,window.location.pathname);
  window.history.replaceState(null,'',target);
  return readAnimeRoute(window.location.hash);
}
const persistentMode = localMode || cloudMode;
const repository = cloudMode ? new CloudLibraryRepository() : new IndexedDbLibraryRepository();
const newId = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const demoSnapshot = (): LibrarySnapshot => ({...emptyLibrary(), entries: structuredClone(entries), progress: structuredClone(initialProgress), collections: structuredClone(collections)});
const labelStatus = (s: AnimeWatchStatus) => s==='paused'?'On hold':s==='planned'?'Plan to watch':s[0]!.toUpperCase()+s.slice(1);
const CATALOGUE_BATCH=60;
const formats:AnimeFormat[]=['tv','film','special','ova','ona','other'];

function progressFor(state: Record<string, AnimeProgress>, entry: AnimeEntry): AnimeProgress {
  return Object.hasOwn(state,entry.id) ? state[entry.id]! : emptyProgress(entry.id);
}

export default function App() {
  const [filters,setFilters]=useState<CatalogueView>(()=>cloudMode?readCatalogueView(window.location.pathname,window.location.hash):defaultCatalogueView());
  const {coverFilter,view,query,statusFilter,genreFilter,sort,collectionFilter,showArchived,favouritesOnly,romanceFilter,endingFilter,rewatchFilter}=filters;
  const [selectedId,setSelectedId] = useState(() => readAnimeRoute(window.location.hash)||(cloudMode&&window.location.pathname==='/anime'?'\u0000missing-route':''));
  const detailOpen = Boolean(selectedId);
  const [catalogueOpen,setCatalogueOpen]=useState(()=>!cloudMode||isCataloguePath(window.location.pathname));
  const homeOpen=cloudMode&&!detailOpen&&!catalogueOpen;
  const [online,setOnline] = useState(navigator.onLine);
  const lastCard=useRef<HTMLAnchorElement|null>(null);
  const previousRoute=useRef<string|null>(null);
  useEffect(()=>{
    const update=()=>setOnline(navigator.onLine);
    window.addEventListener('online',update); window.addEventListener('offline',update);
    return ()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};
  },[]);
  const deferredQuery=useDeferredValue(query);
  const [snapshot, setSnapshot] = useState<LibrarySnapshot>(() => persistentMode ? emptyLibrary() : demoSnapshot());
  const [tagDraft, setTagDraft] = useState('');
  const [loaded, setLoaded] = useState(!persistentMode);
  const [enriching,setEnriching]=useState(false);
  const [busy, setBusy] = useState(false);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [saveConflict,setSaveConflict]=useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  useEffect(()=>{if(!cloudMode||!message)return;const timer=setTimeout(()=>setMessage(''),5000);return()=>clearTimeout(timer);},[message]);

  const [manageCollections,setManageCollections]=useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const lock = useRef(false);
  const savedBase=useRef<LibrarySnapshot>(snapshot);
  const replacingBackup=useRef(false);
  function acceptSaved(value:LibrarySnapshot){savedBase.current=value;replacingBackup.current=false;setSnapshot(value);}
  // Invalidate in-flight reads synchronously before any local mutation or save.
  const mutationEpoch = useRef(0);
  const [visibleLimit,setVisibleLimit]=useState(CATALOGUE_BATCH);
  const {entries: allEntries, collections: groups} = snapshot;
  const archivedIds=useMemo(()=>new Set(snapshot.archivedAnimeIds??[]),[snapshot.archivedAnimeIds]);
  const activeEntries=useMemo(()=>allEntries.filter(a=>!archivedIds.has(a.id)),[allEntries,archivedIds]);
  const catalogue=useMemo(()=>showArchived?allEntries.filter(a=>archivedIds.has(a.id)):activeEntries,[showArchived,allEntries,archivedIds,activeEntries]);
  const progress=useMemo(()=>Object.fromEntries(snapshot.progress.map(item=>[item.animeId,item])),[snapshot.progress]);
  const genres=useMemo(()=>[...new Set(catalogue.flatMap(entry=>entry.genres))].sort(),[catalogue]);
  useEffect(() => {
    if (!persistentMode) return;
    let active = true;
    repository.load().then(s => {
      if (!active) return;
      if(cloudMode){
        const id=restoreSignedInRoute();
        const entry=s.entries.find(a=>a.id===id);
        if(entry)window.history.replaceState(null,'',detailUrl(entry.id,entry.title));
        setSelectedId(id||(window.location.pathname==='/anime'?'\u0000missing-route':''));
        setCatalogueOpen(isCataloguePath(window.location.pathname));
        setFilters(readCatalogueView(window.location.pathname,window.location.hash));
      }
      acceptSaved(s);
      setLoaded(true);
    }).catch(e => {
      if(!active)return;
      setNeedsLogin(e instanceof SignInRequired);
      setError(e instanceof Error ? e.message : 'Library could not be loaded. Existing data has not been overwritten.');
      if(cloudMode&&e instanceof SignInRequired){
        try {if(autoSignInAllowed(window.location.search,Boolean(pendingSignIn(window.sessionStorage))))startSignIn(true);}catch{/* manual sign-in remains available */}
      }
    });
    return () => { active = false; };
  }, []);
  useEffect(()=>{
    const restore=()=>{
      const id=readAnimeRoute(window.location.hash)||(cloudMode&&window.location.pathname==='/anime'?'\u0000missing-route':'');
      setSelectedId(id);setCatalogueOpen(!cloudMode||isCataloguePath(window.location.pathname));
      if(cloudMode&&!id)setFilters(readCatalogueView(window.location.pathname,window.location.hash));
    };
    window.addEventListener('popstate',restore);window.addEventListener('hashchange',restore);
    return ()=>{window.removeEventListener('popstate',restore);window.removeEventListener('hashchange',restore);};
  },[]);
  useEffect(()=>{
    if(!loaded)return;
    setTagDraft(snapshot.progress.find(p=>p.animeId===selectedId)?.tags.join(', ')??'');
    const routeKey=selectedId?'anime:'+selectedId:homeOpen?'home':'catalogue';
    const prior=previousRoute.current;
    previousRoute.current=routeKey;
    // Only move focus after an actual route change, including under StrictMode.
    if(prior===null||prior===routeKey)return;
    const frame=requestAnimationFrame(()=>{
      if(selectedId){window.scrollTo(0,0);document.getElementById('detail-heading')?.focus({preventScroll:true});}
      else if(homeOpen){window.scrollTo(0,0);document.getElementById('home-heading')?.focus({preventScroll:true});}
      else if(lastCard.current?.isConnected && lastCard.current.getClientRects().length)lastCard.current.focus();
      else document.getElementById('catalogue-heading')?.focus({preventScroll:true});
    });
    return ()=>cancelAnimationFrame(frame);
  },[selectedId,loaded,homeOpen]);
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
      const epoch=mutationEpoch.current;
      try {
        const latest=await repository.load();
        if(active && epoch===mutationEpoch.current && !lock.current && latest.revision>snapshot.revision){
          mutationEpoch.current++;
          acceptSaved(latest);
          setTagDraft(latest.progress.find(p=>p.animeId===selectedId)?.tags.join(', ')??'');
        }
      } catch(e){if(active&&epoch===mutationEpoch.current&&e instanceof SignInRequired)setNeedsLogin(true);}
    };
    document.addEventListener('visibilitychange',refresh);
    return ()=>{active=false;document.removeEventListener('visibilitychange',refresh);};
  },[loaded,dirty,busy,enriching,saveConflict,needsLogin,online,snapshot.revision,selectedId]);
  function apply(next: LibrarySnapshot,fullRestore=false) {
    if(lock.current){setError('A save is in progress. Please try the edit again once it finishes.');return;}
    try { const validated=decodeLibrary(next); if(fullRestore)replacingBackup.current=true; mutationEpoch.current++; setSnapshot(validated); setDirty(true); setError(''); setMessage(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Invalid change'); }
  }
  function perform(fn: () => LibrarySnapshot) {
    try { apply(fn()); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to apply change'); }
  }
  async function save() {
    if (!persistentMode || !loaded || lock.current) return;
    lock.current = true; mutationEpoch.current++; setBusy(true); setError(''); setMessage('');
    try { const saved=await saveReconciled(repository,savedBase.current,snapshot,!replacingBackup.current);acceptSaved(saved);setDirty(false);setSaveConflict(false);setMessage(cloudMode?'Saved to private cloud.':'Saved on this device.'); }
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
    lock.current=true;mutationEpoch.current++;setBusy(true);setError('');
    try{
      const latest=await repository.load();
      acceptSaved(latest);browseShelf('all');setTagDraft('');
      setDirty(false);setSaveConflict(false);setNeedsLogin(false);setMessage('Latest saved library loaded.');
    }catch(e){setNeedsLogin(e instanceof SignInRequired);setError(e instanceof Error?e.message:'Reload failed');}
    finally{lock.current=false;setBusy(false);}
  }
  async function logout(allDevices=false) {
    if (!cloudMode || lock.current || (dirty && !window.confirm('Discard unsaved edits and sign out?'))) return;
    if(allDevices&&!window.confirm('Sign out of every Anime Library session, including this device?'))return;
    lock.current=true;mutationEpoch.current++;setBusy(true);
    try { await signOut(allDevices); acceptSaved(emptyLibrary());setDirty(false);try{clearSignIn(window.sessionStorage);}catch{/* unavailable */}window.location.replace('/?auth=signed-out'); }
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
  const searchIds=useMemo(()=>new Set(searchCatalogue(searchable,deferredQuery).map(a=>a.id)),[deferredQuery,searchable]);
  const matches = useMemo(()=>catalogue.filter(a=>searchIds.has(a.id)).filter(item =>
    (coverFilter==='all'||Boolean(safePoster(item.artwork?.url))===(coverFilter==='linked')) &&
    (statusFilter === 'all' || progressFor(progress, item).status === statusFilter) &&
    (genreFilter === 'all' || item.genres.includes(genreFilter)) &&
    (!collectionFilter || progressFor(progress,item).collectionIds.includes(collectionFilter)) &&
    (!favouritesOnly || progressFor(progress,item).favourite===true) &&
    (romanceFilter==='all'||(romanceFilter==='unknown'?progressFor(progress,item).romance===undefined:progressFor(progress,item).romance===(romanceFilter==='yes'))) &&
    (!endingFilter||progressFor(progress,item).ending===endingFilter) && (!rewatchFilter||progressFor(progress,item).rewatchValue===rewatchFilter))
    .sort((a,b) => sort === 'rating' ? (progressFor(progress,b).rating ?? 0) - (progressFor(progress,a).rating ?? 0) || a.title.localeCompare(b.title)
      : sort === 'recent' ? progressFor(progress,b).updatedAt.localeCompare(progressFor(progress,a).updatedAt) || a.title.localeCompare(b.title)
      : a.title.localeCompare(b.title)),[catalogue,searchIds,coverFilter,statusFilter,genreFilter,progress,collectionFilter,favouritesOnly,romanceFilter,endingFilter,rewatchFilter,sort]);
  useEffect(()=>setVisibleLimit(CATALOGUE_BATCH),[deferredQuery,coverFilter,statusFilter,genreFilter,collectionFilter,favouritesOnly,romanceFilter,endingFilter,rewatchFilter,sort,showArchived,view]);
  const selected = allEntries.find(item => item.id === selectedId);
  const current = selected ? progressFor(progress, selected) : undefined;
  const summary = selected && current ? summariseProgress(selected, current) : undefined;
  const selectedReference=selected?.reference202627===undefined?undefined:reference?.records[selected.reference202627];
  const selectedSource=selected?.metadataSources?.at(-1);
  const guide=selected?seasonGuide(selected,selectedReference?.episodes):undefined;
  const guideCount=guide?seasonCount(guide):undefined;
  const communityScore=displayScore(selectedSource?.communityRating??selectedReference?.score??(selected?.reference202627===undefined?undefined:scores[selected.reference202627]??undefined));
  const catalogueHeading=showArchived?'Archived anime':favouritesOnly?'Favourites':collectionFilter?groups.find(g=>g.id===collectionFilter)?.title??'Collection unavailable':genreFilter!=='all'?genreFilter+' anime':statusFilter!=='all'?labelStatus(statusFilter as AnimeWatchStatus):'All Anime';
  useEffect(()=>{document.title=loaded?(selected?'TAL - '+selected.title:detailOpen?'TAL - Anime unavailable':homeOpen?'TAL - Home':'TAL - '+catalogueHeading):'Taiyou’s Anime Library';},[loaded,selected?.title,detailOpen,homeOpen,catalogueHeading]);

  function changeProgress(animeId: string, transform: (previous: AnimeProgress) => AnimeProgress) {
    const entry = allEntries.find(item => item.id === animeId);
    if (!entry) return;
    perform(() => ({...snapshot,progress:[...snapshot.progress.filter(p=>p.animeId!==animeId),transform(progressFor(progress,entry))]}));
  }
  function setUrl(target:string,replace=false){
    if(target===window.location.pathname+window.location.search+window.location.hash)return;
    if(replace)window.history.replaceState(null,'',target);else window.history.pushState(null,'',target);
  }
  function openCatalogue(next:CatalogueView=filters,replace=false){
    if(cloudMode){
      const target=catalogueUrl(next);
      setUrl(target,replace);
      // Use the same validated view on reload, direct entry and in-app navigation.
      const url=new URL(target,window.location.origin);
      setFilters(readCatalogueView(url.pathname,url.hash));
    }else{setUrl(animeRoute(window.location.pathname,window.location.search,''),replace);setFilters(next);}
    setSelectedId('');setCatalogueOpen(true);
  }
  function changeFilters(patch:Partial<CatalogueView>,replace=false){openCatalogue({...filters,...patch},replace);}
  function navigateTo(id:string,title?:string){
    if(!id){openCatalogue();return;}
    setUrl(cloudMode?detailUrl(id,title??allEntries.find(a=>a.id===id)?.title):animeRoute(window.location.pathname,window.location.search,id));
    setSelectedId(id);setCatalogueOpen(!cloudMode);
  }
  function closeDetail(){openCatalogue();}
  function goHome(){
    setManageCollections(false);setShowAdd(false);setShowImport(false);
    if(!cloudMode){openCatalogue(defaultCatalogueView());return;}
    setUrl('/');setSelectedId('');setCatalogueOpen(false);setFilters(defaultCatalogueView());
  }
  function browseShelf(shelf:Shelf){openCatalogue({...shelfView(shelf),view,sort});}
  function browseGenre(genre:string){openCatalogue({...defaultCatalogueView(),genreFilter:genre,view,sort});}
  function browseCollection(id:string){openCatalogue({...defaultCatalogueView(),collectionFilter:id,view,sort});}
  function choose(entry:AnimeEntry){navigateTo(entry.id,entry.title);setTagDraft(progressFor(progress,entry).tags.join(', '));}
  function globalSearch(value:string){
    if(homeOpen||detailOpen||showArchived||favouritesOnly||statusFilter!=='all'||genreFilter!=='all'||collectionFilter||coverFilter!=='all'||romanceFilter!=='all'||endingFilter||rewatchFilter)
      openCatalogue({...defaultCatalogueView(),query:value,view,sort});
    else changeFilters({query:value},Boolean(query));
  }

  if (!loaded) return <main className="app"><header className="masthead"><h1>Taiyou's Anime Library</h1><p role="status">{needsLogin&&new URLSearchParams(window.location.search).get('auth')==='signed-out'?'Signed out.':error || 'Opening your private library…'}</p>{needsLogin && <a className="journal-link" href="/api/auth/login" onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();startSignIn();}}}>Sign in with Hugging Face</a>}{error&&!needsLogin&&<button className="primary-action" onClick={()=>window.location.reload()}>Try again</button>}</header></main>;
  const metrics=libraryStats(snapshot);
  const {completed,watching,watchedTotal}=metrics;
  const cloudStatus=needsLogin?'Sign-in required':!online?'Offline':saveConflict?'Conflict':error?'Needs attention':busy||enriching?'Saving':dirty?'Unsaved':'Connected';
  const filtersActive=Boolean(query||statusFilter!=='all'||genreFilter!=='all'||coverFilter!=='all'||collectionFilter||favouritesOnly||romanceFilter!=='all'||endingFilter||rewatchFilter);
  const extraFiltersActive=Boolean(query||genreFilter!=='all'||coverFilter!=='all'||collectionFilter||romanceFilter!=='all'||endingFilter||rewatchFilter);
  function clearFilters(){openCatalogue({...defaultCatalogueView(),showArchived,sort,view,...(cloudMode?{statusFilter,favouritesOnly}:{})});}
  function openMaintenance(){if(homeOpen||detailOpen)closeDetail();requestAnimationFrame(()=>{const panel=document.querySelector<HTMLDetailsElement>('.background-tools .metadata-panel');if(panel){panel.open=true;panel.scrollIntoView({block:'start'});panel.querySelector('summary')?.focus({preventScroll:true});}});}
  return <main className={'app'+(cloudMode?' private-shell':'')} id="main">
    <a className="skip-link" href={detailOpen?'#detail-heading':homeOpen?'#home-heading':'#catalogue-heading'} onClick={e=>{e.preventDefault();document.getElementById(detailOpen?'detail-heading':homeOpen?'home-heading':'catalogue-heading')?.focus();}}>Skip to {detailOpen?'anime information':homeOpen?'home':'catalogue'}</a>
    <header className={'masthead'+(cloudMode||detailOpen?' masthead-compact':'')+(cloudMode?' private-topbar':'')}>
      <div className="topline">
        <a className="brand-home" aria-label={cloudMode?"Taiyou's Anime Library home":"Taiyou's Anime Library catalogue"} href={cloudMode?'/':animeRoute(window.location.pathname,window.location.search,'')} onClick={event=>{if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();goHome();}}>
          <img className="brand-symbol" src="/branding/sun-dark.webp" width={32} height={32} alt=""/>
          <span className="compact-wordmark" aria-hidden="true"><strong>TAIYOU'S</strong><small>ANIME LIBRARY</small></span>
        </a>
        {cloudMode?<HeaderMenu className="cloud-menu" label={'Cloud settings, '+cloudStatus.toLowerCase()} trigger={<span className="cloud-symbol"><UiIcon name="cloud"/><span className={'cloud-indicator '+(cloudStatus==='Connected'?'connected':cloudStatus==='Offline'||needsLogin||saveConflict||error?'disconnected':'pending')}/>{cloudStatus!=='Connected'&&<small>{cloudStatus}</small>}</span>}>{close=><><h2>Cloud library settings</h2><p>Connection: <strong>{cloudStatus}</strong></p><p>Signed in to your private journal with Hugging Face.</p><div className="header-menu-actions"><button type="button" disabled={busy||enriching||!dirty||!online} onClick={()=>void save()}>Save library</button><button type="button" disabled={busy||enriching||!online} onClick={()=>{close();void logout();}}>Sign out</button><button type="button" disabled={busy||enriching||!online} onClick={()=>{close();void logout(true);}}>Sign out all devices</button></div></>}</HeaderMenu>:<span className="demo-pill">{localMode?'Local journal · not signed in':'Synthetic demo'}</span>}
        {cloudMode&&<label className="global-anime-search"><UiIcon name="search"/><span className="search-label">Search all anime</span><input type="search" aria-label="Search titles or aliases" placeholder="Search all anime…" autoComplete="off" value={query} maxLength={200} onChange={e=>globalSearch(e.target.value)}/>{query&&<button type="button" aria-label="Clear global search" onClick={()=>globalSearch('')}>×</button>}</label>}
      </div>
      <div className="headline"><h1>Taiyou’s <em>Anime Library</em></h1></div>
      {!persistentMode && <p className="demo-access">Development fixtures · Changes reset on refresh. <a href="/">Open private journal</a> · <a href="?local=1">Open local journal</a></p>}
      {!online && <p className="notice" role="status">{cloudMode?'Offline. Keep this tab open to retain unsaved edits.':'Offline'}</p>}
    </header>

    <fieldset className={'journal-workspace'+(detailOpen?' detail-workspace':'')} disabled={busy||enriching}>
      <nav className="journal-navigation" aria-label="Journal views">
        {cloudMode&&<a className={'shelf-nav-link'+(homeOpen?' active':'')} href="/" aria-current={homeOpen?'page':undefined} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();goHome();}}}>Home</a>}
        {cloudMode?<a href="/all-anime" className={'shelf-nav-link'+(!homeOpen&&!detailOpen&&!filtersActive&&!showArchived?' active':'')} aria-current={!homeOpen&&!detailOpen&&!filtersActive&&!showArchived?'page':undefined} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();browseShelf('all');}}}>All Anime <small>{activeEntries.length}</small></a>:<button aria-pressed={!favouritesOnly&&!showArchived&&statusFilter==='all'} onClick={()=>browseShelf('all')}>All anime</button>}
        {(['watching','planned','completed','paused','dropped'] as const).map(status=>{const active=!homeOpen&&!detailOpen&&!favouritesOnly&&!showArchived&&statusFilter===status;const label=status==='watching'?'Currently watching':labelStatus(status);return cloudMode?<a key={status} href={shelfUrl(status)} className={'shelf-nav-link'+(active?' active':'')} aria-current={active?'page':undefined} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();browseShelf(status);}}}>{label} <small>{metrics[status]}</small></a>:<button key={status} aria-pressed={active} onClick={()=>browseShelf(status)}>{label}</button>;})}
        {cloudMode?<a href={shelfUrl('favourites')} className={'shelf-nav-link'+(!homeOpen&&!detailOpen&&favouritesOnly&&!showArchived?' active':'')} aria-current={!homeOpen&&!detailOpen&&favouritesOnly&&!showArchived?'page':undefined} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();browseShelf('favourites');}}}>Favourites ({metrics.favourites})</a>:<button aria-pressed={favouritesOnly&&!showArchived} onClick={()=>browseShelf(favouritesOnly?'all':'favourites')}>Favourites ({metrics.favourites})</button>}
        {!cloudMode&&<button aria-expanded={manageCollections} onClick={()=>{closeDetail();setManageCollections(v=>!v);}}>Manage collections</button>}
        {cloudMode&&<HeaderMenu className="master-menu" label="Master controls" disabled={busy||enriching} trigger={<><UiIcon name="settings"/><span>Master controls</span><UiIcon name="chevron"/></>}>{close=><><h2>Library management</h2><div className="header-menu-actions"><button onClick={()=>{close();browseShelf('all');setShowAdd(v=>!v);}}>+ Add anime</button><button onClick={()=>{close();if(homeOpen||detailOpen)closeDetail();setManageCollections(v=>!v);}}>Manage collections</button><button onClick={()=>{close();if(homeOpen||detailOpen)closeDetail();setShowImport(v=>!v);}}>Import / restore</button><a href={shelfUrl(showArchived?'all':'archived')} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();close();browseShelf(showArchived?'all':'archived');}}}>{showArchived?'Back to library':'Archived ('+archivedIds.size+')'}</a><button onClick={()=>{close();openMaintenance();}}>Metadata and cover maintenance</button><button onClick={()=>{close();try{downloadBackup(snapshot);}catch(e){setError(e instanceof Error?e.message:'Export failed');}}}>Export backup</button></div></>}</HeaderMenu>}
      </nav>
      {manageCollections&&<CollectionManager snapshot={snapshot} onApply={next=>{apply(next);if(collectionFilter&&!next.collections.some(c=>c.id===collectionFilter))changeFilters({collectionFilter:''});}}/>}
      {!cloudMode&&<div className="journal-toolbar">
        <button className="primary-action" onClick={()=>{browseShelf('all');setShowAdd(v=>!v);}} aria-expanded={showAdd}>+ Add anime</button>
        <details className="library-actions"><summary>Library tools</summary><div className="action-menu">
        {cloudMode?<a className="archive-menu-link" href={shelfUrl(showArchived?'all':'archived')} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();browseShelf(showArchived?'all':'archived');}}}>{showArchived?'Back to library':'Archived ('+archivedIds.size+')'}</a>:<button aria-pressed={showArchived} onClick={()=>browseShelf(showArchived?'all':'archived')}>{showArchived?'Back to library':'Archived ('+archivedIds.size+')'}</button>}
        {cloudMode&&<button type="button" onClick={()=>{closeDetail();requestAnimationFrame(()=>{const panel=document.querySelector<HTMLDetailsElement>('.background-tools .metadata-panel');if(panel){panel.open=true;panel.scrollIntoView({block:'start'});panel.querySelector('summary')?.focus({preventScroll:true});}});}}>Metadata and cover maintenance</button>}
        <button onClick={()=>{if(homeOpen)closeDetail();setShowImport(v=>!v);}} aria-expanded={showImport}>{persistentMode?'Import / restore':'Try sample import'}</button>
        {persistentMode && <button onClick={()=>{try{downloadBackup(snapshot);}catch(e){setError(e instanceof Error?e.message:'Export failed');}}}>Export backup</button>}
        </div></details>
        {persistentMode && <>          <button className="primary-action save-library-action" disabled={!dirty||(cloudMode&&!online)} onClick={()=>void save()}>Save library</button>
          <span role="status">{busy?'Saving…':dirty?'Unsaved changes':message||(cloudMode?'':'No unsaved changes')}</span>{cloudMode&&<button onClick={()=>void logout()}>Sign out</button>}</>}
      </div>}
      {cloudMode&&<div className="journal-announcement" role="status">{busy?'Saving…':dirty?'Unsaved changes':message}</div>}
      {error && <p className="journal-error" role="alert">{error}</p>}
      {persistentMode&&(saveConflict||needsLogin)&&<div className="import-panel"><h3>Recover unsaved changes</h3><p>Your draft has not been discarded. Overlapping changes or repeated concurrent saves need your review. Export it before reloading or signing in again.</p><div className="journal-toolbar"><button onClick={()=>{try{downloadBackup(snapshot);}catch(e){setError(String(e));}}}>Export unsaved draft</button><button onClick={()=>void reloadSaved()}>Reload saved library</button>{cloudMode&&needsLogin&&<button onClick={()=>{if(window.confirm('Have you exported any unsaved edits? Signing in leaves this page.'))startSignIn();}}>Sign in again</button>}</div></div>}
      {showAdd && <form className="journal-form" onSubmit={e=>{
        e.preventDefault(); const data=new FormData(e.currentTarget);
        try {
          const total=String(data.get('total')??'');
          const next=addAnime(snapshot,{title:String(data.get('title')??''),seasonTitle:String(data.get('season')??''),format:String(data.get('format')) as AnimeFormat,total:total?Number(total):null},newId,now());
          apply(next); const item=next.entries.at(-1)!; navigateTo(item.id,item.title);setTagDraft('');setShowAdd(false);
        }catch(err){setError(err instanceof Error?err.message:'Unable to add anime');}
      }}>
        <label>Anime title<input name="title" required maxLength={200}/></label>
        <label>First season<input name="season" placeholder="Season 1" maxLength={200}/></label>
        <label>Format<select name="format">{formats.map(f=><option key={f} value={f}>{f.toUpperCase()}</option>)}</select></label>
        <label>Episode total (optional)<input name="total" type="number" min="0" max="100000"/></label>
        <button className="primary-action" type="submit">Create anime</button>
      </form>}

      {showImport && <ImportTools snapshot={snapshot} localMode={persistentMode} onApply={(next,fullRestore)=>{apply(next,fullRestore);browseShelf('all');setTagDraft('');setShowImport(false);}}/>}
    {homeOpen&&<EditorialHome entries={activeEntries} progress={progress} collections={groups} onOpen={choose} onBrowse={browseShelf} onGenre={browseGenre} onCollection={browseCollection}/>}
    <div className="workspace" hidden={homeOpen}>
      {!homeOpen&&<section hidden={detailOpen} className="catalogue" aria-labelledby="catalogue-heading">
        <div className="section-heading"><div><h2 tabIndex={-1} id="catalogue-heading">{cloudMode?catalogueHeading:'Browse your catalogue'}</h2></div><span className="count" aria-live="polite">{matches.length>visibleLimit?`${visibleLimit} of ${matches.length} shown`:`${matches.length} anime`}</span></div>
        <div className="browse-tools">
          {cloudMode&&<div className="primary-filters"><label className="compact-filter"><UiIcon name="filter"/><select aria-label="Genre" value={genreFilter} onChange={e=>changeFilters({genreFilter:e.target.value})}><option value="all">All genres</option>{genres.map(genre=><option value={genre} key={genre}>{genre}</option>)}</select></label><label className="compact-filter"><UiIcon name="sort"/><select aria-label="Sort by" value={sort} onChange={e=>changeFilters({sort:e.target.value})}><option value="title">Title A–Z</option><option value="rating">My rating</option><option value="recent">Recently updated</option></select></label></div>}
          <div className="view-toggle" aria-label="Catalogue layout">{(['grid','list'] as const).map(mode=><button key={mode} aria-pressed={view===mode} onClick={()=>changeFilters({view:mode})}>{cloudMode&&<UiIcon name={mode}/>}<span>{mode==='grid'?'Grid':'List'}</span></button>)}</div>
          {!cloudMode&&<label className="filter-search">Search titles or aliases
            <input type="search" placeholder="Find an anime…" autoComplete="off" value={query} onChange={event => changeFilters({query:event.target.value})} />
          </label>}
          <details className="filter-panel"><summary>{cloudMode&&<UiIcon name="settings"/>}Filters and sorting</summary><div className="filters">
          <label>Watch status
            <select value={statusFilter} onChange={event => changeFilters({statusFilter:event.target.value})}>
              <option value="all">All statuses</option>
              {statuses.map(status => <option value={status} key={status}>{status[0]!.toUpperCase() + status.slice(1)}</option>)}
            </select>
          </label>
          {cloudMode&&<label>Cover artwork<select value={coverFilter} onChange={e=>changeFilters({coverFilter:e.target.value})}><option value="all">All artwork</option><option value="linked">Linked cover</option><option value="missing">Missing cover</option></select></label>}
          {!cloudMode&&<label>Genre
            <select value={genreFilter} onChange={event => changeFilters({genreFilter:event.target.value})}>
              <option value="all">All genres</option>
              {genres.map(genre => <option value={genre} key={genre}>{genre}</option>)}
            </select>
          </label>}
          <label>Romance Tag<select value={romanceFilter} onChange={e=>changeFilters({romanceFilter:e.target.value})}><option value="all">All</option><option value="yes">Yes</option><option value="no">No</option><option value="unknown">Unspecified</option></select></label>
          <label>Ending<select value={endingFilter} onChange={e=>changeFilters({endingFilter:e.target.value})}><option value="">All endings</option>{[...new Set(snapshot.progress.map(p=>p.ending).filter(Boolean))].sort().map(v=><option key={v} value={v}>{v}</option>)}</select></label>
          <label>Rewatch Value<select value={rewatchFilter} onChange={e=>changeFilters({rewatchFilter:e.target.value})}><option value="">All values</option>{[...new Set(snapshot.progress.map(p=>p.rewatchValue).filter(Boolean))].sort().map(v=><option key={v} value={v}>{v}</option>)}</select></label>
          {!cloudMode&&<label>Sort by<select value={sort} onChange={e=>changeFilters({sort:e.target.value})}><option value="title">Title</option><option value="rating">Rating</option><option value="recent">Recently updated</option></select></label>}
          <label>Collection<select value={collectionFilter} onChange={e=>changeFilters({collectionFilter:e.target.value})}><option value="">All collections</option>{groups.map(g=><option value={g.id} key={g.id}>{g.title}</option>)}</select></label>
        </div>
        </details>{(cloudMode?extraFiltersActive:filtersActive)&&<button className="clear-filters" type="button" onClick={clearFilters}>Clear filters</button>}</div>
        {matches.length ? <ul className={'cards cards-'+view}>
          {matches.slice(0,visibleLimit).map((item) => {
            const state = progressFor(progress, item);
            const row=item.reference202627===undefined?undefined:reference?.records[item.reference202627];
            const posterTheme=item.id==='anime:azure-archive'?0:item.id==='anime:clockwork-garden'?1:item.id==='anime:amber-journey'?2:Array.from(item.title).reduce((sum,c)=>sum+c.charCodeAt(0),0)%3;
            const providerScore=displayScore(item.metadataSources?.at(-1)?.communityRating??row?.score??(item.reference202627===undefined?undefined:scores[item.reference202627]??undefined));

            return <li key={item.id}>
              <a href={cloudMode?detailUrl(item.id,item.title):animeRoute(window.location.pathname,window.location.search,item.id)} className="series-card"
                aria-label={'Open '+item.title+' · '+labelStatus(state.status)+(state.favourite?' · Favourite':'')+(state.rating?' · My rating '+state.rating:'')+(providerScore!==undefined?' · Community '+providerScore:'')} onClick={event => {if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return;event.preventDefault();lastCard.current=event.currentTarget;choose(item);}}>
                <span aria-hidden="true" className={'poster poster-' + posterTheme}>
                  {cloudMode&&!detailOpen?<CoverImage key={item.artwork?.url??item.id} url={safePoster(item.artwork?.url)} title={item.title}/>:null}
                </span>
                <span className="series-copy">
                  <span className="series-title">{item.title}</span>
                  <span className="series-meta">{item.genres.slice(0,2).join(' · ')}</span>{providerScore!==undefined&&<span className="series-meta">Community {providerScore}/10</span>}
                  <span className="series-foot"><span className="status-chip">{labelStatus(state.status)}</span>
                    {state.favourite&&<span className="gold-text" aria-label="Favourite">★</span>}{state.rating!==undefined&&<span className="gold-text">My {state.rating}/10</span>}
                  </span>
                </span>
                <span className="card-chevron" aria-hidden="true">›</span>
              </a>
            </li>;
          })}
        </ul> : <p className="empty" role="status">{catalogue.length?'No anime match those filters. Try a different title, genre or status.':showArchived?'No archived anime.':'Your catalogue is empty. Add an anime or import your workbook to get started.'}</p>}
        {matches.length>visibleLimit&&<div className="catalogue-more"><button type="button" onClick={()=>{const first=visibleLimit;setVisibleLimit(n=>n+CATALOGUE_BATCH);requestAnimationFrame(()=>document.querySelectorAll<HTMLAnchorElement>('.catalogue .series-card')[first]?.focus());}}>Show more anime ({matches.length-visibleLimit} remaining)</button></div>}
      </section>}

      <section hidden={!detailOpen} className="detail" aria-labelledby="detail-heading">
        {detailOpen && selected && current && summary && guide ? <div key={selected.id} className="detail-content editorial-detail">
          <div className="detail-top detail-hero">
            <div className="detail-hero-backdrop" aria-hidden="true">{safePoster(selected.artwork?.url)&&<PosterImage url={safePoster(selected.artwork?.url)!} priority/>}</div>
            <div className="detail-art">
              <CoverImage key={selected.artwork?.url??selected.id} url={cloudMode?safePoster(selected.artwork?.url):!persistentMode&&entries.some(e=>e.id===selected.id)?'/art/landscape-'+entries.findIndex(e=>e.id===selected.id)+'.webp':undefined} title={selected.title} detail/>
            </div>
            <div className="detail-overview">
              <p className="eyebrow">ANIME DETAILS{archivedIds.has(selected.id)?' · ARCHIVED':''}</p>
              <h2 tabIndex={-1} id="detail-heading">{selected.title}</h2>
              <div className="detail-facts">
                {(selected.releaseYear??selectedReference?.year)!==undefined&&<span>{selected.releaseYear??selectedReference?.year}</span>}
                {selectedReference?.format&&<span>{selectedReference.format}</span>}
                {communityScore!==undefined&&<span className="gold-text">★ {communityScore}/10 community</span>}
                {guideCount!==undefined&&<span>{guideCount} {guideCount===1?'season':'seasons'}</span>}
                {guide.total!==undefined&&<span>{guide.total} episodes{guide.source==='provider'?' listed':guide.source==='reference'?' (reference)':''}</span>}
                <span className="hero-watch-status">{labelStatus(current.status)}</span>
              </div>
              <div className="genre-tags" aria-label="Browse by genre">{selected.genres.map(genre => cloudMode?<a key={genre} href={genreUrl(genre)} aria-label={'Browse '+genre+' anime'} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();browseGenre(genre);}}}>{genre}</a>:<button type="button" key={genre} aria-label={'Browse '+genre+' anime'} onClick={()=>browseGenre(genre)}>{genre}</button>)}</div>
              <button className="archive-action favourite-action" aria-pressed={current.favourite===true} onClick={()=>perform(()=>setFavourite(snapshot,selected.id,!current.favourite,now()))}>{current.favourite?'Remove from favourites':'Add to favourites'}</button>
              <div className="detail-personal-controls">
                <label htmlFor="watch-status">Watching status<select id="watch-status" value={current.status} onChange={event => changeProgress(selected.id, state => setWatchStatus(state, event.target.value as AnimeWatchStatus, now()))}>{statuses.map(status => <option key={status} value={status}>{labelStatus(status)}</option>)}</select></label>
                <label>My rating
                <select aria-label="My rating" value={current.rating ?? ''} onChange={event => changeProgress(selected.id, state => updateAnnotations(state, { rating: event.target.value ? Number(event.target.value) : null }, new Date().toISOString()))}>
                  <option value="">Unrated</option>
                  {Array.from({ length: 10 }, (_, index) => index + 1).map(rating => <option key={rating} value={rating}>{rating}/10</option>)}
                </select>
              </label>
              </div>
            </div>
          </div>
          <div className="detail-editorial-columns">
            <aside className="detail-sidebar">
              <section className="anime-info-panel progress-panel" aria-label="Viewing progress"><div className="panel-overline">YOUR JOURNEY</div><h3>Watching progress</h3>
                <div className="progress-status">{labelStatus(current.status)}</div>
                {summary.listedEpisodes>0?<><strong className="progress-amount">{summary.watchedKnown}<small> / {summary.listedEpisodes}</small></strong><progress max={summary.listedEpisodes} value={summary.watchedKnown} aria-label="Tracked episode progress"/><p>Episodes marked watched in your tracking list.</p></>:<p>Individual episode progress has not been recorded. Your watch status is preserved.</p>}
              </section>
              <section className="anime-info-panel detail-info-panel"><div className="panel-overline">ANIME INFORMATION</div><h3>Details</h3><dl>
                <div><dt>Release year</dt><dd>{selected.releaseYear??selectedReference?.year??'Unknown'}</dd></div>
                <div><dt>Format</dt><dd>{selectedReference?.format??'Unknown'}</dd></div>
                <div><dt>Seasons</dt><dd>{guideCount??'Unknown'}</dd></div>
                <div><dt>Episodes</dt><dd>{guide.total??'Unknown'}</dd></div>
                <div><dt>Community rating</dt><dd>{communityScore!==undefined?communityScore+'/10':'Unrated'}</dd></div>
                <div><dt>My rating</dt><dd>{current.rating!==undefined?current.rating+'/10':'Unrated'}</dd></div>
                {current.romance!==undefined&&<div><dt>Romance</dt><dd>{current.romance?'Yes':'No'}</dd></div>}
                {selectedReference?.studios.length? <div><dt>Studios</dt><dd>{selectedReference.studios.join(', ')}</dd></div>:null}
              </dl></section>
          <details className="disclosure detail-secondary">
            <summary>More anime information</summary>
            {selected.aliases.length>0&&<p className="aliases">{selected.aliases.join(' · ')}</p>}
            {selectedReference?.studios.length? <p>Studios: {selectedReference.studios.join(', ')}</p>:null}
            {selectedSource&&<p className="season-note"><a href={sourceUrl(selectedSource.externalId)} target="_blank" rel="noreferrer">TVmaze</a> · {selectedSource.listedEpisodeCount??'Unknown'} listed episodes</p>}
            {selectedSource?.seasonCounts?.map(season=><p className="season-note" key={season.season}>Raw provider season {season.season}: {season.episodes} listed episodes</p>)}
            {selected.artwork&&<p className="season-note">Artwork: {selected.artwork.attribution}</p>}
            {cloudMode&&selectedReference&&<p className="season-note"><a href="https://github.com/manami-project/anime-offline-database/releases/tag/2026-27">Anime Offline Database</a> · <a href="https://github.com/manami-project/anime-offline-database/blob/2026-27/LICENSE">ODbL / DbCL</a></p>}
          </details>
          <details className="notes-section disclosure"><summary>Personal notes, tags &amp; collections</summary>
            <div className="notes-grid">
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
            </div></details>
          <details className="disclosure detail-maintenance" open={selected.needsMetadataReview===true||undefined}><summary>Manage anime information</summary>
            <form className="compact-form" key={selected.id+'-rename'} onSubmit={e=>{e.preventDefault();const d=new FormData(e.currentTarget);perform(()=>renameAnime(snapshot,selected.id,String(d.get('rename')??'')));}}>
            <label>Franchise title<input name="rename" defaultValue={selected.title} required maxLength={200}/></label><button type="submit">Rename</button>
          </form>
            {cloudMode&&<ReferenceDetails key={selected.id+String(selected.metadataSources?.at(-1)?.externalId)} entry={selected} finishReview={()=>apply({...snapshot,entries:snapshot.entries.map(a=>a.id===selected.id?{...a,needsMetadataReview:false}:a)})} link={id=>apply({...snapshot,entries:snapshot.entries.map(a=>a.id===selected.id?{...a,reference202627:id,needsMetadataReview:false}:a)})}/>}
          <MetadataTools key={selected.id} snapshot={snapshot} anime={selected} cloudMode={cloudMode} onApply={apply}/>
            <button className="archive-action" onClick={()=>{perform(()=>setArchived(snapshot,selected.id,!archivedIds.has(selected.id)));closeDetail();}}>{archivedIds.has(selected.id)?'Restore to library':'Move to archive'}</button>
          </details>
            </aside>
            <div className="detail-main-column">
              <section className="anime-info-panel synopsis-panel"><div className="panel-overline">ABOUT THE STORY</div><h3>Synopsis</h3><p className="synopsis">{selected.synopsis||'Synopsis not available.'}</p></section>
              <SeasonGuidePanel guide={guide}/>
              <section className="anime-info-panel tracking-panel" aria-label="Personal episode tracking">
          <div className="episodes-heading">
            <div className="panel-overline">YOUR PERSONAL TRACKING</div><h3>Tracked episodes</h3>
            <p>{selected.seasons.length?'Tick only the episodes you have watched. Specials and re-releases have their own IDs.':'No individual episodes are tracked yet. The series guide above is independent of your watch history.'}</p>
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
                <details className="season-maintenance"><summary>Manage season and episode list</summary><SeasonEditor key={season.id} snapshot={snapshot} animeId={selected.id} season={season} onApply={apply}/><form className="compact-form season-form" onSubmit={e=>{e.preventDefault();const form=e.currentTarget,d=new FormData(form);const number=String(d.get('number')??'');perform(()=>addEpisode(snapshot,selected.id,season.id,String(d.get('episode')??''),number?Number(number):undefined,newId,String(d.get('kind')) as AnimeEpisodeKind));form.reset();}}>
                  <label>Episode title<input name="episode" required maxLength={200}/></label><label>Number<input name="number" type="number" min="0"/></label><label>Kind<select name="kind"><option value="regular">Episode</option><option value="special">Special</option><option value="ova">OVA</option></select></label><button type="submit">Add episode</button>
                </form>
                </details>
                 {season.regularEpisodeTotal === null ? <p className="season-note">Regular episode total not yet confirmed.</p> : null}
              </details>;
            })}
          </div>
          <details className="disclosure"><summary>Add season</summary><form className="compact-form" key={selected.id+'-season'} onSubmit={e=>{e.preventDefault();const form=e.currentTarget,d=new FormData(form),total=String(d.get('total')??'');perform(()=>addSeason(snapshot,selected.id,String(d.get('season')??''),total?Number(total):null,newId,String(d.get('format')) as AnimeFormat));form.reset();}}>
            <label>New season<input name="season" required maxLength={200}/></label><label>Format<select name="format">{formats.map(f=><option key={f} value={f}>{f.toUpperCase()}</option>)}</select></label><label>Episode total<input name="total" type="number" min="0" max="100000"/></label><button type="submit">Add season</button>
          </form></details>
              </section>
            </div>
          </div>
        <div className="detail-return"><button className="archive-action" onClick={closeDetail}>← Back to catalogue</button></div>
        </div> : <><h2 id="detail-heading" tabIndex={-1}>Anime unavailable</h2><p className="empty">This title is not in the current catalogue.</p><button className="archive-action" onClick={closeDetail}>Back to catalogue</button></>}
      </section>
    </div>
      <div hidden={detailOpen||homeOpen||cloudMode} className="journal-dashboard" aria-label="Library statistics">
        <div><strong>{activeEntries.length}</strong><span>Franchises</span></div>
        <div><strong>{watching}</strong><span>Watching</span></div>
        <div><strong>{completed}</strong><span>Completed</span></div>
        <div><strong>{watchedTotal}</strong><span>Episodes watched</span></div>
      </div>
      <details hidden={detailOpen||homeOpen} className="journal-statistics"><summary>Detailed viewing statistics</summary>
        <dl>{[['Plan to watch',metrics.planned],['On hold',metrics.paused],['Dropped',metrics.dropped],['Rated franchises',metrics.rated],['Mean personal rating',metrics.averageRating===null?'Unrated':metrics.averageRating.toFixed(1)+'/10'],['Known runtime watched',metrics.knownMinutes+' min'],['Watched episodes with unknown runtime',metrics.unknownRuntime]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </details>
    </fieldset>
    <div className="background-tools" hidden={(detailOpen||homeOpen)&&!enriching}>
    {cloudMode&&<BulkMetadata onOpen={setMetadataOpen} reference={reference} snapshot={snapshot} disabled={busy||dirty||saveConflict||needsLogin||!online} onRunning={running=>{lock.current=running;mutationEpoch.current++;setEnriching(running);}} review={entry=>{choose(entry);}} checkpoint={async next=>{
      try {
        const saved=await saveReconciled(repository,savedBase.current,next);
        acceptSaved(saved);setDirty(false);setMessage('Saved to private cloud.');return saved;
      } catch(e){setSaveConflict(e instanceof RevisionConflict);setNeedsLogin(e instanceof SignInRequired);throw e;}
    }}/>}
    </div>
    <footer>{cloudMode?'Private owner journal · Authenticated cloud storage':localMode?'Local development journal · Automatic device saves · No cloud connection':'Standalone anime tracker prototype · Local-only synthetic data · No external services connected'}</footer>
  </main>;
}