import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {flushSync} from 'react-dom';
import { entries, initialProgress, collections } from './data/catalogue';
import { episodesFor } from './domain/episodes';
import { searchCatalogue } from './domain/search';
import { emptyProgress, markEpisode, setWatchStatus, summariseProgress, updateAnnotations } from './domain/progress';
import type { AnimeEntry, AnimeProgress, AnimeWatchStatus, AnimeFormat, AnimeEpisodeKind } from './domain/types';
import { decodeLibrary, emptyLibrary, type LibrarySnapshot } from './domain/library';
import { IndexedDbLibraryRepository, RevisionConflict } from './domain/libraryRepository';
import { CloudLibraryRepository, SignInRequired, signOut } from './domain/cloudLibraryRepository';
import {saveReconciled,type UnconfirmedSave} from './domain/reconcileLibrary';
import {autosaveDelay,nextFailure,rebaseDraft,resumeAfterEdit,type SaveFailure} from './domain/saveRecovery';
import {openSessionChannel} from './domain/sessionChannel';
import {SaveRecovery} from './components/SaveRecovery';
import { addAnime, addSeason, addEpisode, renameAnime, updateSeasonAnnotation, setArchived } from './domain/catalogueCommands';
import { ImportTools, downloadBackup } from './components/ImportTools';
import { MetadataTools } from './components/MetadataTools';
import {loadReference} from './domain/animeReference';
import {ReferenceDetails} from './components/ReferenceDetails';
import {BulkMetadata} from './components/BulkMetadata';
import {safePoster,sourceUrl} from './domain/metadata';
import { CollectionManager, SeasonEditor } from './components/JournalTools';
import { setFavourite, libraryStats, saveCollection } from './domain/journalTools';
import { CoverImage } from './components/CoverImage';
import {PosterImage} from './components/PosterImage';
import { animeRoute, readAnimeRoute } from './domain/animeRoutes';
import {catalogueUrl,readCatalogueView,defaultCatalogueView,shelfView,shelfUrl,genreUrl,collectionUrl,tagUrl,detailUrl,isCataloguePath,managementView,advancedSearchUrl,type ManagementView,type CatalogueView,type Shelf} from './domain/libraryRoutes';
import {journalMode,pendingSignIn,rememberSignIn,clearSignIn,autoSignInAllowed,signedInRoute} from './domain/journalEntry';
import {EditorialHome} from './components/EditorialHome';
import {displayScore} from './domain/displayScore';
import {HeaderMenu,UiIcon} from './components/HeaderMenu';
import {CloudConnection} from './components/CloudConnection';
import {ThemeSelector} from './components/ThemeSelector';
import {SiteFooter} from './components/SiteFooter';
import {LibraryAnalytics} from './components/LibraryAnalytics';
import {AdvancedAnimeSearch} from './components/AdvancedAnimeSearch';
import {TagEditor} from './components/TagEditor';
import {CollectionPicker} from './components/CollectionPicker';
import {ratingSummary} from './domain/ratings';
import {initialTheme,applyTheme,type LibraryTheme} from './domain/theme';
import {cloudPresentation} from './domain/cloudPresentation';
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
const formats:AnimeFormat[]=['tv','film','special','ova','ona','other'];

function progressFor(state: Record<string, AnimeProgress>, entry: AnimeEntry): AnimeProgress {
  return Object.hasOwn(state,entry.id) ? state[entry.id]! : emptyProgress(entry.id);
}

export default function App() {
  const [theme,setTheme]=useState<LibraryTheme>(initialTheme);
  const changeTheme=(next:LibraryTheme)=>{applyTheme(next);setTheme(next);};
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [management,setManagement]=useState<ManagementView|null>(()=>cloudMode?managementView(window.location.pathname):null);
  const [filters,setFilters]=useState<CatalogueView>(()=>cloudMode?readCatalogueView(window.location.pathname,window.location.hash):defaultCatalogueView());
  const {coverFilter,view,query,statusFilter,genreFilter,sort,collectionFilter,tagFilter,showArchived,favouritesOnly,romanceFilter,endingFilter,rewatchFilter}=filters;
  const [selectedId,setSelectedId] = useState(() => readAnimeRoute(window.location.hash)||(cloudMode&&window.location.pathname==='/anime'?'\u0000missing-route':''));
  const detailOpen = Boolean(selectedId);
  const [catalogueOpen,setCatalogueOpen]=useState(()=>!cloudMode||isCataloguePath(window.location.pathname));
  const homeOpen=cloudMode&&!detailOpen&&!catalogueOpen&&!management;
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
  const [loaded, setLoaded] = useState(!persistentMode);
  const [enriching,setEnriching]=useState(false);
  const [busy, setBusy] = useState(false);
  // Saving leaves the journal editable; busy covers reload and sign-out, which replace it.
  const [saving,setSaving]=useState(false);
  const working=busy||saving;
  const [needsLogin, setNeedsLogin] = useState(false);
  const [saveConflict,setSaveConflict]=useState(false);
  const [saveFailure,setSaveFailure]=useState<SaveFailure|null>(null);
  const [dirty, setDirty] = useState(false);
  const dirtyNow=useRef(false);
  function markDirty(value:boolean){dirtyNow.current=value;setDirty(value);}
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const confirmedAction=useRef('');
  useEffect(()=>{if(!cloudMode||!message)return;const timer=setTimeout(()=>setMessage(''),5000);return()=>clearTimeout(timer);},[message]);

  const [manageCollections,setManageCollections]=useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const lock = useRef(false);
  const saveInFlight=useRef(false);
  const savedBase=useRef<LibrarySnapshot>(snapshot);
  // Latest draft, readable by a save that started before the most recent edit.
  const draft=useRef<LibrarySnapshot>(snapshot);
  const replacingBackup=useRef(false);
  // Saves of this draft whose replies were lost; replaced whenever the draft stops descending from them.
  const unconfirmed=useRef<UnconfirmedSave[]>([]);
  function acceptSaved(value:LibrarySnapshot,next=value){savedBase.current=value;draft.current=next;replacingBackup.current=false;unconfirmed.current=[];setSnapshot(next);}
  // Invalidate in-flight reads synchronously before any local mutation or save.
  const mutationEpoch = useRef(0);
  // Counts session endings so that a response already in flight cannot restore a cleared library.
  const sessionLosses=useRef(0);
  const sessionChannel=useRef<ReturnType<typeof openSessionChannel>|null>(null);
  // Uses only refs and state setters, so effects may safely keep the first render's copy.
  function sessionLost(){
    sessionLosses.current++;mutationEpoch.current++;
    setNeedsLogin(true);
    if(dirtyNow.current)return;
    acceptSaved(emptyLibrary());setLoaded(false);setSaveConflict(false);setSaveFailure(null);setMessage('');
    setError('Your session has ended. Sign in again to open your library.');
  }
  useEffect(()=>{
    if(!cloudMode)return;
    const channel=openSessionChannel(()=>sessionLost());
    sessionChannel.current=channel;
    return()=>{channel.close();sessionChannel.current=null;};
  },[]);
  const {entries: allEntries, collections: groups} = snapshot;
  const archivedIds=useMemo(()=>new Set(snapshot.archivedAnimeIds??[]),[snapshot.archivedAnimeIds]);
  const activeEntries=useMemo(()=>allEntries.filter(a=>!archivedIds.has(a.id)),[allEntries,archivedIds]);
  const catalogue=useMemo(()=>showArchived?allEntries.filter(a=>archivedIds.has(a.id)):activeEntries,[showArchived,allEntries,archivedIds,activeEntries]);
  const progress=useMemo(()=>Object.fromEntries(snapshot.progress.map(item=>[item.animeId,item])),[snapshot.progress]);
  const genres=useMemo(()=>[...new Set(catalogue.flatMap(entry=>entry.genres))].sort(),[catalogue]);
  const availableTags=useMemo(()=>[...new Set(snapshot.progress.filter(p=>!archivedIds.has(p.animeId)).flatMap(p=>p.tags))].sort((a,b)=>a.localeCompare(b)),[snapshot.progress,archivedIds]);
  useEffect(() => {
    if (!persistentMode) return;
    let active = true;
    const losses=sessionLosses.current;
    repository.load().then(s => {
      if (!active||losses!==sessionLosses.current) return;
      if(cloudMode){
        const id=restoreSignedInRoute();
        const entry=s.entries.find(a=>a.id===id);
        if(entry)window.history.replaceState(null,'',detailUrl(entry.id,entry.title));
        setSelectedId(id||(window.location.pathname==='/anime'?'\u0000missing-route':''));
        setCatalogueOpen(isCataloguePath(window.location.pathname));
        setManagement(managementView(window.location.pathname));
        setFilters(readCatalogueView(window.location.pathname,window.location.hash));
      }
      acceptSaved(s);
      setLoaded(true);
    }).catch(e => {
      if(!active||losses!==sessionLosses.current)return;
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
      setSelectedId(id);setCatalogueOpen(!cloudMode||isCataloguePath(window.location.pathname));setManagement(cloudMode?managementView(window.location.pathname):null);
      if(cloudMode&&!id)setFilters(readCatalogueView(window.location.pathname,window.location.hash));
    };
    window.addEventListener('popstate',restore);window.addEventListener('hashchange',restore);
    return ()=>{window.removeEventListener('popstate',restore);window.removeEventListener('hashchange',restore);};
  },[]);
  useEffect(()=>{
    if(!loaded)return;
    const routeKey=selectedId?'anime:'+selectedId:management??(homeOpen?'home':'catalogue');
    const prior=previousRoute.current;
    previousRoute.current=routeKey;
    // Only move focus after an actual route change, including under StrictMode.
    if(prior===null||prior===routeKey)return;
    const frame=requestAnimationFrame(()=>{
      if(selectedId){window.scrollTo(0,0);document.getElementById('detail-heading')?.focus({preventScroll:true});}
      else if(homeOpen){window.scrollTo(0,0);document.getElementById('home-heading')?.focus({preventScroll:true});}
      else if(management){window.scrollTo(0,0);document.getElementById('management-heading')?.focus({preventScroll:true});}
      else if(lastCard.current?.isConnected && lastCard.current.getClientRects().length)lastCard.current.focus();
      else document.getElementById('catalogue-heading')?.focus({preventScroll:true});
    });
    return ()=>cancelAnimationFrame(frame);
  },[selectedId,loaded,homeOpen,management]);
  useEffect(() => {
    if (!persistentMode || !dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  // Refresh a clean journal when returning from another device or browser tab.
  useEffect(()=>{
    if(!persistentMode||!loaded||dirty||working||enriching||saveConflict||needsLogin||!online)return;
    let active=true;
    const refresh=async()=>{
      if(document.visibilityState!=='visible'||lock.current)return;
      const epoch=mutationEpoch.current;
      try {
        const latest=await repository.load();
        if(active && epoch===mutationEpoch.current && !lock.current && latest.revision>snapshot.revision){
          mutationEpoch.current++;
          acceptSaved(latest);
        }
      } catch(e){if(active&&epoch===mutationEpoch.current&&e instanceof SignInRequired)sessionLost();}
    };
    document.addEventListener('visibilitychange',refresh);
    return ()=>{active=false;document.removeEventListener('visibilitychange',refresh);};
  },[loaded,dirty,working,enriching,saveConflict,needsLogin,online,snapshot.revision,selectedId]);
  function apply(next: LibrarySnapshot,fullRestore=false,successMessage=''):boolean {
    // Edits made during a save are rebased onto its result. A full restore cannot be merged, so it waits.
    if(lock.current&&(fullRestore||!saveInFlight.current)){setError('A save is in progress. Please try again once it finishes.');return false;}
    try {
      const validated=decodeLibrary(next),editedAt=Date.now();
      if(fullRestore){replacingBackup.current=true;unconfirmed.current=[];}
      mutationEpoch.current++;draft.current=validated;setSnapshot(validated);markDirty(true);
      setSaveFailure(failure=>failure&&resumeAfterEdit(failure,editedAt));
      setError('');setMessage('');if(successMessage)confirmedAction.current=successMessage;
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : 'Invalid change');return false; }
  }
  function perform(fn: () => LibrarySnapshot,successMessage='') {
    try { apply(fn(),false,successMessage); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to apply change'); }
  }
  async function save(manual=false) {
    if (!persistentMode || !loaded || lock.current) return;
    const submitted=draft.current,losses=sessionLosses.current,confirmed=confirmedAction.current;
    lock.current=true;saveInFlight.current=true;mutationEpoch.current++;confirmedAction.current='';
    setSaving(true);setMessage('');if(manual)setError('');
    try {
      const saved=await saveReconciled(repository,savedBase.current,submitted,!replacingBackup.current,unconfirmed.current);
      const next=rebaseDraft(submitted,draft.current,saved),pending=next!==saved;
      if(pending)confirmedAction.current||=confirmed;
      // Commit before another input event can build an edit from the previous revision.
      flushSync(()=>{
        acceptSaved(saved,next);markDirty(pending);setSaveConflict(false);setSaveFailure(null);
        setNeedsLogin(false);
        if(!pending)setMessage(cloudMode?confirmed:'Saved on this device.');
        // Signed out elsewhere while this save was completing.
        if(losses!==sessionLosses.current)sessionLost();
      });
    } catch (e) {
      confirmedAction.current||=confirmed;
      if(e instanceof SignInRequired){setSaveFailure(null);sessionLost();}
      else if(e instanceof RevisionConflict){setSaveFailure(null);setSaveConflict(true);setNeedsLogin(losses!==sessionLosses.current);}
      else {const failedAt=Date.now();setSaveFailure(failure=>nextFailure(manual?null:failure,e,failedAt));}
    } finally { lock.current=false;saveInFlight.current=false;setSaving(false); }
  }
  useEffect(()=>{
    if(!persistentMode||!loaded||!dirty||working||enriching||saveConflict||needsLogin||(cloudMode&&!online))return;
    const delay=autosaveDelay(saveFailure,Date.now());
    if(delay===null)return;
    const timer=setTimeout(()=>void save(),delay);
    return ()=>clearTimeout(timer);
  },[snapshot,loaded,dirty,working,enriching,saveConflict,needsLogin,saveFailure,online]);
  async function reloadSaved(){
    if(lock.current)return;
    if(dirty&&!window.confirm('Replace this unsaved draft with the latest saved version? Export your draft first if you need it.'))return;
    const losses=sessionLosses.current;
    lock.current=true;mutationEpoch.current++;setBusy(true);setError('');
    try{
      const latest=await repository.load();
      if(losses!==sessionLosses.current)throw new SignInRequired();
      acceptSaved(latest);browseShelf('all');
      markDirty(false);setSaveConflict(false);setNeedsLogin(false);setSaveFailure(null);confirmedAction.current='';setMessage('Latest saved library loaded.');
    }catch(e){if(e instanceof SignInRequired)sessionLost();else setError(e instanceof Error?e.message:'Reload failed');}
    finally{lock.current=false;setBusy(false);}
  }
  async function logout(allDevices=false) {
    if (!cloudMode || lock.current || (dirty && !window.confirm('Discard unsaved edits and sign out?'))) return;
    if(allDevices&&!window.confirm('Sign out of every Anime Library session, including this device?'))return;
    lock.current=true;mutationEpoch.current++;setBusy(true);
    try { await signOut(allDevices); sessionChannel.current?.announceSignOut();acceptSaved(emptyLibrary());markDirty(false);try{clearSignIn(window.sessionStorage);}catch{/* unavailable */}window.location.replace('/?auth=signed-out'); }
    catch(e){if(e instanceof SignInRequired)sessionLost();else setError(e instanceof Error?e.message:'Sign-out failed');}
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
  const needIndex=hasReference&&((management==='maintenance'&&metadataOpen)||detailOpen||(management!=='advanced-search'&&Boolean(query.trim())));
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
    (!tagFilter || progressFor(progress,item).tags.includes(tagFilter)) &&
    (!favouritesOnly || progressFor(progress,item).favourite===true) &&
    (romanceFilter==='all'||(romanceFilter==='unknown'?progressFor(progress,item).romance===undefined:progressFor(progress,item).romance===(romanceFilter==='yes'))) &&
    (!endingFilter||progressFor(progress,item).ending===endingFilter) && (!rewatchFilter||progressFor(progress,item).rewatchValue===rewatchFilter))
    .sort((a,b) => sort === 'rating' ? (progressFor(progress,b).rating ?? 0) - (progressFor(progress,a).rating ?? 0) || a.title.localeCompare(b.title)
      : sort === 'recent' ? progressFor(progress,b).updatedAt.localeCompare(progressFor(progress,a).updatedAt) || a.title.localeCompare(b.title)
      : a.title.localeCompare(b.title)),[catalogue,searchIds,coverFilter,statusFilter,genreFilter,progress,collectionFilter,tagFilter,favouritesOnly,romanceFilter,endingFilter,rewatchFilter,sort]);
  const selected = allEntries.find(item => item.id === selectedId);
  const current = selected ? progressFor(progress, selected) : undefined;
  const summary = selected && current ? summariseProgress(selected, current) : undefined;
  const selectedReference=selected?.reference202627===undefined?undefined:reference?.records[selected.reference202627];
  const selectedSource=selected?.metadataSources?.at(-1);
  const guide=selected?seasonGuide(selected,selectedReference?.episodes):undefined;
  const guideCount=guide?seasonCount(guide):undefined;
  const communityScore=displayScore(selectedSource?.communityRating??selectedReference?.score??(selected?.reference202627===undefined?undefined:scores[selected.reference202627]??undefined));
  const catalogueHeading=showArchived?'Archived anime':favouritesOnly?'Favourites':collectionFilter?groups.find(g=>g.id===collectionFilter)?.title??'Collection unavailable':tagFilter?'Tagged '+tagFilter:genreFilter!=='all'?genreFilter+' anime':statusFilter!=='all'?labelStatus(statusFilter as AnimeWatchStatus):'All Anime';
  useEffect(()=>{document.title=loaded?(selected?'TAL - '+selected.title:detailOpen?'TAL - Anime unavailable':management?'TAL - '+(management==='analytics'?'Viewing statistics':management==='advanced-search'?'Advanced search':'Metadata maintenance'):homeOpen?'TAL - Home':'TAL - '+catalogueHeading):'Taiyou’s Anime Library';},[loaded,selected?.title,detailOpen,homeOpen,management,catalogueHeading]);

  function changeProgress(animeId: string, transform: (previous: AnimeProgress) => AnimeProgress,successMessage='') {
    const entry = allEntries.find(item => item.id === animeId);
    if (!entry) return;
    perform(() => ({...snapshot,progress:[...snapshot.progress.filter(p=>p.animeId!==animeId),transform(progressFor(progress,entry))]}),successMessage);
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
    setSelectedId('');setCatalogueOpen(true);setManagement(null);
  }
  function changeFilters(patch:Partial<CatalogueView>,replace=false){openCatalogue({...filters,...patch},replace);}
  function navigateTo(id:string,title?:string){
    if(!id){openCatalogue();return;}
    setUrl(cloudMode?detailUrl(id,title??allEntries.find(a=>a.id===id)?.title):animeRoute(window.location.pathname,window.location.search,id));
    setSelectedId(id);setCatalogueOpen(!cloudMode);setManagement(null);setFiltersOpen(false);
  }
  function closeDetail(){openCatalogue();}
  function goHome(){
    setFiltersOpen(false);setManageCollections(false);setShowAdd(false);setShowImport(false);
    if(!cloudMode){openCatalogue(defaultCatalogueView());return;}
    setUrl('/');setSelectedId('');setCatalogueOpen(false);setManagement(null);setFilters(defaultCatalogueView());
  }
  function browseShelf(shelf:Shelf){openCatalogue({...shelfView(shelf),view,sort});}
  function browseGenre(genre:string){openCatalogue({...defaultCatalogueView(),genreFilter:genre,view,sort});}
  function browseCollection(id:string){openCatalogue({...defaultCatalogueView(),collectionFilter:id,view,sort});}
  function browseTag(tag:string){openCatalogue({...defaultCatalogueView(),tagFilter:tag,view,sort});}
  function choose(entry:AnimeEntry){navigateTo(entry.id,entry.title);}
  function globalSearch(value:string){
    if(management==='advanced-search'){const target=advancedSearchUrl(value);setUrl(target,true);setFilters(readCatalogueView('/advanced-search',new URL(target,window.location.origin).hash));return;}
    if(homeOpen||detailOpen||management||showArchived||favouritesOnly||statusFilter!=='all'||genreFilter!=='all'||collectionFilter||tagFilter||coverFilter!=='all'||romanceFilter!=='all'||endingFilter||rewatchFilter)
      openCatalogue({...defaultCatalogueView(),query:value,view,sort});
    else changeFilters({query:value},Boolean(query));
  }

  // Novel Library bootstrap layout. Keep authentication and retry behaviour unchanged.
  if (!loaded) {
    const awaitingLibrary=!needsLogin&&!error;
    const status=needsLogin&&new URLSearchParams(window.location.search).get('auth')==='signed-out'?'Signed out.':error||(cloudMode?'Opening your private library…':'Opening your library…');
    return <main className="library-bootstrap" role={awaitingLibrary?'status':undefined} aria-live={awaitingLibrary?'polite':undefined} aria-label={awaitingLibrary?undefined:'Private library sign-in'}>
      {awaitingLibrary&&<div className="library-bootstrap-mark" aria-hidden="true">✦</div>}
      <strong>Taiyou's Anime Library</strong>
      <span role={awaitingLibrary?undefined:'status'}>{status}</span>
      {needsLogin&&<a className="bootstrap-action" href="/api/auth/login" onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();startSignIn();}}}>Sign in with Hugging Face</a>}
      {error&&!needsLogin&&<button type="button" className="bootstrap-action" onClick={()=>window.location.reload()}>Try again</button>}
    </main>;
  }
  const metrics=libraryStats(snapshot);
  const {completed,watching,watchedTotal}=metrics;
  const cloud=cloudPresentation({online,needsLogin,busy:working,enriching,dirty,saveConflict,error:error||(saveFailure?.message??'')});
  const saveProblem=!persistentMode?undefined:needsLogin?'sign-in':saveConflict?'conflict':saveFailure?'failed':undefined;
  function exportDraft(){try{downloadBackup(snapshot);}catch(e){setError(e instanceof Error?e.message:'Export failed');}}
  const filtersActive=Boolean(query||statusFilter!=='all'||genreFilter!=='all'||coverFilter!=='all'||collectionFilter||tagFilter||favouritesOnly||romanceFilter!=='all'||endingFilter||rewatchFilter);
  const extraFiltersActive=Boolean(query||genreFilter!=='all'||coverFilter!=='all'||collectionFilter||tagFilter||romanceFilter!=='all'||endingFilter||rewatchFilter);
  function clearFilters(){openCatalogue({...defaultCatalogueView(),showArchived,sort,view,...(cloudMode?{statusFilter,favouritesOnly}:{})});}
  function openManagement(next:ManagementView){setFiltersOpen(false);setShowAdd(false);setShowImport(false);setManageCollections(false);const target=next==='advanced-search'?advancedSearchUrl(query):'/'+next;setUrl(target);setSelectedId('');setCatalogueOpen(false);setManagement(next);setFilters(next==='advanced-search'?readCatalogueView('/advanced-search',new URL(target,window.location.origin).hash):defaultCatalogueView());}
  function openMaintenance(){openManagement('maintenance');}
  return <main className={'app'+(cloudMode?' private-shell':'')} id="main">
    <a className="skip-link" href={detailOpen?'#detail-heading':management?'#management-heading':homeOpen?'#home-heading':'#catalogue-heading'} onClick={e=>{e.preventDefault();document.getElementById(detailOpen?'detail-heading':management?'management-heading':homeOpen?'home-heading':'catalogue-heading')?.focus();}}>Skip to {detailOpen?'anime information':management?'management':homeOpen?'home':'catalogue'}</a>
    <header className={'masthead'+(cloudMode||detailOpen?' masthead-compact':'')+(cloudMode?' private-topbar':'')}>
      <div className="topline">
        <a className="brand-home" aria-label={cloudMode?"Taiyou's Anime Library home":"Taiyou's Anime Library catalogue"} href={cloudMode?'/':animeRoute(window.location.pathname,window.location.search,'')} onClick={event=>{if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();goHome();}}>
          <img className="brand-symbol" src="/branding/sun-dark.webp" width={32} height={32} alt=""/>
          <span className="compact-wordmark" aria-hidden="true"><strong>TAIYOU'S</strong><small>ANIME LIBRARY</small></span>
        </a>
        {cloudMode?<CloudConnection {...cloud}
          canSave={!working&&!enriching&&dirty&&online&&!needsLogin}
          canSignOut={!working&&!enriching&&online&&!needsLogin}
          onSave={()=>void save(true)} onSignOut={allDevices=>void logout(allDevices)}/>:<span className="demo-pill">{localMode?'Local journal · not signed in':'Synthetic demo'}</span>}
        <div className="top-actions">
        {cloudMode&&<label className="global-anime-search"><UiIcon name="search"/><span className="search-label">Search all anime</span><input type="search" aria-label="Search titles or aliases" placeholder="Search all anime…" autoComplete="off" value={query} maxLength={200} onChange={e=>globalSearch(e.target.value)}/>{query&&<button type="button" aria-label="Clear global search" onClick={()=>globalSearch('')}>×</button>}</label>}
        {cloudMode&&<a className="advanced-search-launch" href={advancedSearchUrl(query)} aria-label="Advanced search" aria-current={management==='advanced-search'?'page':undefined} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();openManagement('advanced-search');}}}><UiIcon name="search"/><span>Advanced search</span></a>}
        <ThemeSelector value={theme} onChange={changeTheme}/>
        </div>
      </div>
      <div className="headline"><h1>Taiyou’s <em>Anime Library</em></h1></div>
      {!persistentMode && <p className="demo-access">Development fixtures · Changes reset on refresh. <a href="/">Open private journal</a> · <a href="?local=1">Open local journal</a></p>}
      {!online && <p className="notice" role="status">{cloudMode?'Offline. Keep this tab open to retain unsaved edits.':'Offline'}</p>}
    </header>

    {saveProblem&&<SaveRecovery problem={saveProblem} failure={saveFailure} saving={saving} disabled={working||enriching||(cloudMode&&!online)}
      onRetry={()=>void save(true)} onExport={exportDraft} onReload={()=>void reloadSaved()}/>}
    <fieldset className={'journal-workspace'+(detailOpen?' detail-workspace':'')} disabled={busy||enriching}>
      <nav className="journal-navigation" aria-label="Journal views">
        <div className="shelf-nav-links">
        {cloudMode&&<a className={'shelf-nav-link'+(homeOpen?' active':'')} href="/" aria-current={homeOpen?'page':undefined} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();goHome();}}}>Home</a>}
        {cloudMode?<a href="/all-anime" className={'shelf-nav-link'+(!homeOpen&&!detailOpen&&!management&&!filtersActive&&!showArchived?' active':'')} aria-current={!homeOpen&&!detailOpen&&!management&&!filtersActive&&!showArchived?'page':undefined} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();browseShelf('all');}}}>All Anime <small>{activeEntries.length}</small></a>:<button aria-pressed={!favouritesOnly&&!showArchived&&statusFilter==='all'} onClick={()=>browseShelf('all')}>All anime</button>}
        {(['watching','planned','completed','paused','dropped'] as const).map(status=>{const active=!homeOpen&&!detailOpen&&!management&&!favouritesOnly&&!showArchived&&statusFilter===status;const label=status==='watching'?'Currently watching':labelStatus(status);return cloudMode?<a key={status} href={shelfUrl(status)} className={'shelf-nav-link'+(active?' active':'')} aria-current={active?'page':undefined} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();browseShelf(status);}}}>{label} <small>{metrics[status]}</small></a>:<button key={status} aria-pressed={active} onClick={()=>browseShelf(status)}>{label}</button>;})}
        {cloudMode?<a href={shelfUrl('favourites')} className={'shelf-nav-link'+(!homeOpen&&!detailOpen&&favouritesOnly&&!showArchived?' active':'')} aria-current={!homeOpen&&!detailOpen&&favouritesOnly&&!showArchived?'page':undefined} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();browseShelf('favourites');}}}>Favourites ({metrics.favourites})</a>:<button aria-pressed={favouritesOnly&&!showArchived} onClick={()=>browseShelf(favouritesOnly?'all':'favourites')}>Favourites ({metrics.favourites})</button>}
        {!cloudMode&&<button aria-expanded={manageCollections} onClick={()=>{closeDetail();setManageCollections(v=>!v);}}>Manage collections</button>}
        </div><div className="shelf-nav-tools">
        {cloudMode&&<HeaderMenu className="browse-menu tags-menu" label="Tags" trigger={<><span>Tags</span><UiIcon name="chevron"/></>}>{close=><><h2>Browse tags</h2><div className="browse-menu-items">{availableTags.length?availableTags.map(tag=><a key={tag} href={tagUrl(tag)} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();close();browseTag(tag);}}}>{tag}</a>):<p>No tags yet</p>}</div></>}</HeaderMenu>}
        {cloudMode&&<HeaderMenu className="browse-menu collections-menu" label="Collections" trigger={<><span>Collections</span><UiIcon name="chevron"/></>}>{close=><><h2>Your collections</h2><div className="browse-menu-items">{groups.length?groups.map(group=><a key={group.id} href={collectionUrl(group.id)} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();close();browseCollection(group.id);}}}>{group.title}</a>):<p>No collections yet</p>}</div><div className="header-menu-actions"><button onClick={()=>{close();if(homeOpen||detailOpen||management)closeDetail();setManageCollections(v=>!v);}}>Manage collections</button></div></>}</HeaderMenu>}
        {cloudMode&&<HeaderMenu className="master-menu" label="Master controls" disabled={busy||enriching} trigger={<><UiIcon name="settings"/><span>Master controls</span><UiIcon name="chevron"/></>}>{close=><><h2>Master controls</h2><div className="header-menu-actions"><button onClick={()=>{close();openManagement('analytics');}}>Analytics</button><button onClick={()=>{close();browseShelf('all');setShowAdd(v=>!v);}}>+ Add anime</button><button onClick={()=>{close();if(homeOpen||detailOpen||management)closeDetail();setManageCollections(v=>!v);}}>Manage collections</button><button onClick={()=>{close();if(homeOpen||detailOpen||management)closeDetail();setShowImport(v=>!v);}}>Import / restore</button><a href={shelfUrl(showArchived?'all':'archived')} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();close();browseShelf(showArchived?'all':'archived');}}}>{showArchived?'Back to library':'Archived ('+archivedIds.size+')'}</a><button onClick={()=>{close();openMaintenance();}}>Metadata and cover maintenance</button><button onClick={()=>{close();try{downloadBackup(snapshot);}catch(e){setError(e instanceof Error?e.message:'Export failed');}}}>Export backup</button></div></>}</HeaderMenu>}
        </div>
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
        {persistentMode && <>          <button className="primary-action save-library-action" disabled={working||!dirty||(cloudMode&&!online)} onClick={()=>void save(true)}>Save library</button>
          <span role="status">{working?'Saving…':dirty?'Unsaved changes':message||(cloudMode?'':'No unsaved changes')}</span>{cloudMode&&<button onClick={()=>void logout()}>Sign out</button>}</>}
      </div>}
      {cloudMode&&<div className="journal-announcement" role="status">{saveProblem?'':working?'Saving…':enriching?'Metadata maintenance in progress':dirty?'Unsaved changes':message}</div>}
      {error && <p className="journal-error" role="alert">{error}</p>}
      {showAdd && <form className="journal-form" onSubmit={e=>{
        e.preventDefault(); const data=new FormData(e.currentTarget);
        try {
          const total=String(data.get('total')??'');
          const next=addAnime(snapshot,{title:String(data.get('title')??''),seasonTitle:String(data.get('season')??''),format:String(data.get('format')) as AnimeFormat,total:total?Number(total):null},newId,now());
          apply(next,false,'Anime added.'); const item=next.entries.at(-1)!; navigateTo(item.id,item.title);setShowAdd(false);
        }catch(err){setError(err instanceof Error?err.message:'Unable to add anime');}
      }}>
        <label>Anime title<input name="title" required maxLength={200}/></label>
        <label>First season<input name="season" placeholder="Season 1" maxLength={200}/></label>
        <label>Format<select name="format">{formats.map(f=><option key={f} value={f}>{f.toUpperCase()}</option>)}</select></label>
        <label>Episode total (optional)<input name="total" type="number" min="0" max="100000"/></label>
        <button className="primary-action" type="submit">Create anime</button>
      </form>}

      {showImport && <ImportTools snapshot={snapshot} localMode={persistentMode} onApply={(next,fullRestore)=>{if(!apply(next,fullRestore,fullRestore?'Library restored.':'Import completed.'))return;browseShelf('all');setShowImport(false);}}/>}
    {homeOpen&&<EditorialHome entries={activeEntries} progress={progress} collections={groups} onOpen={choose} onBrowse={browseShelf} onGenre={browseGenre} onCollection={browseCollection}/>}
    {management==='analytics'&&<LibraryAnalytics total={activeEntries.length} metrics={metrics}/>}
    {management==='advanced-search'&&<AdvancedAnimeSearch entries={activeEntries} progress={progress} collections={groups} nameQuery={query} onNameQueryChange={globalSearch} onOpen={choose} onClose={()=>browseShelf('all')}/>}
    <div className="workspace" hidden={homeOpen||Boolean(management)}>
      {!homeOpen&&!management&&<section hidden={detailOpen} className="catalogue" aria-labelledby="catalogue-heading">
        <div className="section-heading"><div><h2 tabIndex={-1} id="catalogue-heading">{cloudMode?catalogueHeading:'Browse your catalogue'}</h2></div><span className="count" aria-live="polite">{`${matches.length} anime`}</span></div>
        <div className="browse-tools">
          {cloudMode&&<div className="primary-filters"><label className="compact-filter"><UiIcon name="filter"/><select aria-label="Genre" value={genreFilter} onChange={e=>changeFilters({genreFilter:e.target.value})}><option value="all">All genres</option>{genres.map(genre=><option value={genre} key={genre}>{genre}</option>)}</select></label><label className="compact-filter"><UiIcon name="sort"/><select aria-label="Sort by" value={sort} onChange={e=>changeFilters({sort:e.target.value})}><option value="title">Title A–Z</option><option value="rating">My rating</option><option value="recent">Recently updated</option></select></label></div>}
          <div className="view-toggle" aria-label="Catalogue layout">{(['grid','list'] as const).map(mode=><button key={mode} aria-pressed={view===mode} onClick={()=>changeFilters({view:mode})}>{cloudMode&&<UiIcon name={mode}/>}<span>{mode==='grid'?'Grid':'List'}</span></button>)}</div>
          {!cloudMode&&<label className="filter-search">Search titles or aliases
            <input type="search" placeholder="Find an anime…" autoComplete="off" value={query} onChange={event => changeFilters({query:event.target.value})} />
          </label>}
          <button type="button" className="filter-toggle" aria-expanded={filtersOpen} aria-controls="additional-filters" onClick={()=>setFiltersOpen(value=>!value)}>{cloudMode&&<UiIcon name="settings"/>}Filters and sorting</button>
          {(cloudMode?extraFiltersActive:filtersActive)&&<button className="clear-filters" type="button" onClick={clearFilters}>Clear filters</button>}
          <div className="filter-panel" id="additional-filters" hidden={!filtersOpen}><div className="filters">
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
          <label>Tag<select value={tagFilter} onChange={e=>changeFilters({tagFilter:e.target.value})}><option value="">All tags</option>{availableTags.map(tag=><option key={tag} value={tag}>{tag}</option>)}</select></label>
          <label>Collection<select value={collectionFilter} onChange={e=>changeFilters({collectionFilter:e.target.value})}><option value="">All collections</option>{groups.map(g=><option value={g.id} key={g.id}>{g.title}</option>)}</select></label>
        </div>
        </div></div>
        {matches.length ? <ul className={'cards cards-'+view}>
          {matches.map((item) => {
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
                    {state.favourite&&<span className="gold-text" aria-label="Favourite">★</span>}{state.rating!==undefined&&<span className="gold-text">My {ratingSummary(state.rating)}</span>}
                  </span>
                </span>
                <span className="card-chevron" aria-hidden="true">›</span>
              </a>
            </li>;
          })}
        </ul> : <p className="empty" role="status">{catalogue.length?'No anime match those filters. Try a different title, genre or status.':showArchived?'No archived anime.':'Your catalogue is empty. Add an anime or import your workbook to get started.'}</p>}
      </section>}

      <section hidden={!detailOpen} className="detail" aria-labelledby="detail-heading">
        {detailOpen && selected && current && summary && guide ? <div key={selected.id} className="detail-content editorial-detail">
          <div className="detail-return"><button className="archive-action" onClick={closeDetail}>← Back to catalogue</button></div>
          <div className="detail-top detail-hero">
            <div className="detail-hero-backdrop" aria-hidden="true">{safePoster(selected.artwork?.url)&&<PosterImage url={safePoster(selected.artwork?.url)!} priority/>}</div>
            <div className="detail-art">
              <CoverImage key={selected.artwork?.url??selected.id} url={cloudMode?safePoster(selected.artwork?.url):!persistentMode&&entries.some(e=>e.id===selected.id)?'/art/landscape-'+entries.findIndex(e=>e.id===selected.id)+'.webp':undefined} title={selected.title} detail/>
            </div>
            <div className="detail-overview">
              {archivedIds.has(selected.id)&&<p className="eyebrow">ARCHIVED</p>}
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
              <button className="archive-action favourite-action" aria-pressed={current.favourite===true} onClick={()=>perform(()=>setFavourite(snapshot,selected.id,!current.favourite,now()),current.favourite?'Removed from favourites.':'Added to favourites.')}><span aria-hidden="true">{current.favourite?'★':'☆'}</span> {current.favourite?'Remove from favourites':'Add to favourites'}</button>
              <div className="detail-personal-controls">
                <label htmlFor="watch-status">Watching status<select id="watch-status" value={current.status} onChange={event => changeProgress(selected.id, state => setWatchStatus(state, event.target.value as AnimeWatchStatus, now()))}>{statuses.map(status => <option key={status} value={status}>{labelStatus(status)}</option>)}</select></label>
                <label>My rating
                <select aria-label="My rating" value={current.rating ?? ''} onChange={event => changeProgress(selected.id, state => updateAnnotations(state, { rating: event.target.value ? Number(event.target.value) : null }, new Date().toISOString()),'Rating updated.')}>
                  <option value="">Unrated</option>
                  {Array.from({ length: 10 }, (_, index) => index + 1).map(rating => <option key={rating} value={rating}>{ratingSummary(rating)}</option>)}
                </select>
              </label>
              </div>
            </div>
          </div>
          <div className="detail-editorial-columns">
            <aside className="detail-sidebar">
              <section className="anime-info-panel progress-panel" aria-label="Viewing progress"><h3>Watching progress</h3>
                <div className="progress-status">{labelStatus(current.status)}</div>
                {summary.listedEpisodes>0?<><strong className="progress-amount">{summary.watchedKnown}<small> / {summary.listedEpisodes}</small></strong><progress max={summary.listedEpisodes} value={summary.watchedKnown} aria-label="Tracked episode progress"/><p>Episodes marked watched in your tracking list.</p></>:<p>Individual episode progress has not been recorded. Your watch status is preserved.</p>}
              </section>
              {(current.romance!==undefined||Boolean(selectedReference?.studios.length))&&<section className="anime-info-panel detail-info-panel"><h3>Additional details</h3><dl>
                {current.romance!==undefined&&<div><dt>Romance</dt><dd>{current.romance?'Yes':'No'}</dd></div>}
                {selectedReference?.studios.length? <div><dt>Studios</dt><dd>{selectedReference.studios.join(', ')}</dd></div>:null}
              </dl></section>}
          <details className="disclosure detail-secondary">
            <summary>More anime information</summary>
            {selected.aliases.length>0&&<p className="aliases">{selected.aliases.join(' · ')}</p>}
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
              <TagEditor tags={current.tags} availableTags={availableTags} linked={cloudMode} onBrowse={browseTag} onChange={tags=>changeProgress(selected.id,state=>updateAnnotations(state,{tags},now()),'Tags updated.')}/>
              <CollectionPicker groups={groups} selected={current.collectionIds} linked={cloudMode} onBrowse={browseCollection}
                onToggle={(id,include)=>changeProgress(selected.id,state=>updateAnnotations(state,{collectionIds:include?[...state.collectionIds,id]:state.collectionIds.filter(cid=>cid!==id)},now()),'Collection updated.')}
                onCreate={title=>perform(()=>saveCollection(snapshot,newId(),title),'Collection created.')}/>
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
              <section className="anime-info-panel synopsis-panel"><h3>Synopsis</h3><p className="synopsis">{selected.synopsis||'Synopsis not available.'}</p></section>
              <section className="anime-info-panel season-experience" aria-label="Seasons and episodes">
              <SeasonGuidePanel guide={guide}/>
              <section className="tracking-panel" aria-label="Personal episode tracking">
          <div className="episodes-heading">
            <h3>Personal episode tracking</h3>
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
                  <label>Season rating<select aria-label={season.title+' rating'} value={annotation.rating??''} onChange={e=>perform(()=>updateSeasonAnnotation(snapshot,{...annotation,rating:e.target.value?Number(e.target.value):undefined}))}><option value="">Unrated</option>{Array.from({length:10},(_,i)=><option key={i+1} value={i+1}>{ratingSummary(i+1)}</option>)}</select></label>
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
              </section>
            </div>
          </div>
        </div> : <><h2 id="detail-heading" tabIndex={-1}>Anime unavailable</h2><p className="empty">This title is not in the current catalogue.</p><button className="archive-action" onClick={closeDetail}>Back to catalogue</button></>}
      </section>
    </div>
      <div hidden={detailOpen||homeOpen||cloudMode||Boolean(management)} className="journal-dashboard" aria-label="Library statistics">
        <div><strong>{activeEntries.length}</strong><span>Franchises</span></div>
        <div><strong>{watching}</strong><span>Watching</span></div>
        <div><strong>{completed}</strong><span>Completed</span></div>
        <div><strong>{watchedTotal}</strong><span>Episodes watched</span></div>
      </div>
      <details hidden={cloudMode||detailOpen||homeOpen} className="journal-statistics"><summary>Detailed viewing statistics</summary>
        <dl>{[['Plan to watch',metrics.planned],['On hold',metrics.paused],['Dropped',metrics.dropped],['Rated franchises',metrics.rated],['Mean personal rating',metrics.averageRating===null?'Unrated':metrics.averageRating.toFixed(1)+'/10'],['Known runtime watched',metrics.knownMinutes+' min'],['Watched episodes with unknown runtime',metrics.unknownRuntime]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </details>
    </fieldset>
    <div className="background-tools management-page" hidden={management!=='maintenance'&&!enriching}>
    {management==='maintenance'&&<><h2 id="management-heading" tabIndex={-1}>Metadata and cover maintenance</h2><p className="management-note">Routine enrichment runs through the scheduled workflow. Manual recovery and review are available here.</p></>}
    {cloudMode&&<BulkMetadata onOpen={setMetadataOpen} reference={reference} snapshot={snapshot} disabled={working||dirty||saveConflict||needsLogin||!online} onRunning={running=>{lock.current=running;mutationEpoch.current++;setEnriching(running);}} review={entry=>{choose(entry);}} checkpoint={async next=>{
      const losses=sessionLosses.current;
      try {
        // A failed checkpoint never becomes the draft, so it must not be remembered as its ancestor.
        const saved=await saveReconciled(repository,savedBase.current,next);
        if(losses!==sessionLosses.current)throw new SignInRequired();
        acceptSaved(saved);markDirty(false);return saved;
      } catch(e){setSaveConflict(e instanceof RevisionConflict);if(e instanceof SignInRequired)sessionLost();throw e;}
    }}/>}
    </div>
    {cloudMode?<SiteFooter/>:<footer>{localMode?'Local development journal · Automatic device saves · No cloud connection':'Synthetic development journal'}</footer>}
  </main>;
}