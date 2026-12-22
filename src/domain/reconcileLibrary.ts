import {decodeLibrary,exportLibrary,type LibrarySnapshot} from './library';
import {RevisionConflict,type LibraryRepository} from './libraryRepository';

// Inputs are normalised by the strict decoder, including nested property order.
// Array order within a record is meaningful; outer collections are keyed by stable IDs.
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
function reconcileRows<T>(base:T[],draft:T[],remote:T[],key:(row:T)=>string):T[]{
  const b=new Map(base.map(row=>[key(row),row]));
  const d=new Map(draft.map(row=>[key(row),row]));
  const r=new Map(remote.map(row=>[key(row),row]));
  // Retain remote order; append locally added records. Deletions use absent map entries.
  const out:T[]=[];
  for(const id of new Set([...r.keys(),...d.keys(),...b.keys()])){
    const before=b.get(id),local=d.get(id),latest=r.get(id);
    if(!equal(local,before)&&!equal(latest,before)&&!equal(local,latest))throw new RevisionConflict();
    const chosen=equal(local,before)?latest:local;
    if(chosen!==undefined)out.push(chosen);
  }
  return out;
}
export function reconcileLibrary(base:LibrarySnapshot,draft:LibrarySnapshot,remote:LibrarySnapshot):LibrarySnapshot{
  if(base.revision!==draft.revision||remote.revision<=base.revision)throw new RevisionConflict();
  const b=decodeLibrary(base),d=decodeLibrary(draft),r=decodeLibrary(remote);
  try{
    const merged=decodeLibrary({...r,
      entries:reconcileRows(b.entries,d.entries,r.entries,row=>row.id),
      progress:reconcileRows(b.progress,d.progress,r.progress,row=>row.animeId),
      seasonAnnotations:reconcileRows(b.seasonAnnotations,d.seasonAnnotations,r.seasonAnnotations,row=>row.seasonId),
      collections:reconcileRows(b.collections,d.collections,r.collections,row=>row.id),
      archivedAnimeIds:reconcileRows(b.archivedAnimeIds??[],d.archivedAnimeIds??[],r.archivedAnimeIds??[],id=>id),
    });
    // Reject cross-record reference collisions and oversized combinations before any retry.
    exportLibrary(merged);
    return merged;
  }catch{throw new RevisionConflict();}
}

/** A write whose outcome is unknown. `sent` differs from `draft` when it was merged with newer remote data. */
export interface UnconfirmedSave {draft:LibrarySnapshot;sent:LibrarySnapshot}
// Snapshots can be large. Forgetting an old one only means that a conflict is shown instead.
const MAX_UNCONFIRMED=8;
function remember(unconfirmed:UnconfirmedSave[],draft:LibrarySnapshot,sent:LibrarySnapshot){
  if(unconfirmed.some(item=>item.sent===sent))return;
  unconfirmed.push({draft,sent});
  if(unconfirmed.length>MAX_UNCONFIRMED)unconfirmed.shift();
}
/** The remote is our own write only if it is the very next revision and its whole content matches. */
function wasApplied(sent:LibrarySnapshot,remote:LibrarySnapshot){
  return remote.revision===sent.revision+1&&equal(decodeLibrary({...sent,revision:remote.revision}),decodeLibrary(remote));
}

/** Keep the original common ancestor and original draft across bounded CAS retries.
 * Never adopt an unsuccessful intermediate rebase as the saved baseline.
 * `unconfirmed` carries writes with a lost reply between calls. Every later `draft` must descend from
 * the drafts in it, so callers must replace it whenever they replace the draft.
 * Full backup restoration has replacement semantics and is deliberately strict.
 */
export async function saveReconciled(repository:LibraryRepository,base:LibrarySnapshot,draft:LibrarySnapshot,allowReconcile=true,unconfirmed:UnconfirmedSave[]=[]):Promise<LibrarySnapshot>{
  if(base.revision!==draft.revision)throw new RevisionConflict();
  let candidate=draft,ancestor=base;
  for(let attempt=0;attempt<4;attempt++){
    try{return await repository.save(candidate.revision,candidate);}
    catch(error){
      if(!allowReconcile)throw error;
      if(!(error instanceof RevisionConflict)){remember(unconfirmed,draft,candidate);throw error;}
      if(attempt===3)throw error;
      const latest=await repository.load();
      if(latest.revision<=candidate.revision)throw error;
      // Compare with the draft behind our own write, not with `sent`: a merged `sent` also holds another
      // device's changes, which would then look as if this draft had removed them.
      ancestor=unconfirmed.find(item=>wasApplied(item.sent,latest))?.draft??ancestor;
      candidate=reconcileLibrary(ancestor,draft,latest);
    }
  }
  throw new RevisionConflict();
}
