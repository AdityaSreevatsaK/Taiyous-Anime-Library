import type {LibrarySnapshot} from './library';
import {TransientFailure} from './cloudLibraryRepository';
import {reconcileLibrary} from './reconcileLibrary';

export const AUTOSAVE_DELAY=1800;
// Four automatic retries at most; after that the next edit or a manual retry resumes saving.
const RETRY_DELAYS=[5_000,15_000,45_000,120_000];

export interface SaveFailure {
  message:string;
  attempts:number;
  /** Time of the next automatic attempt, or null when only an edit or manual retry may resume. */
  retryAt:number|null;
  /** Earliest attempt permitted by the server's Retry-After response. */
  notBefore:number;
}
/** Conflicts and sign-in failures have their own recovery states and must never be passed here. */
export function nextFailure(previous:SaveFailure|null,error:unknown,now:number):SaveFailure {
  const attempts=(previous?.attempts??0)+1;
  const message=error instanceof Error?error.message:'Save failed. Changes remain unsaved.';
  if(!(error instanceof TransientFailure))return {message,attempts,retryAt:null,notBefore:0};
  const notBefore=now+error.retryAfterSeconds*1000;
  const delay=RETRY_DELAYS[attempts-1];
  return {message,attempts,notBefore,retryAt:delay===undefined?null:Math.max(now+delay,notBefore)};
}
/** A new edit restarts the bounded series but still honours a server rate limit. */
export function resumeAfterEdit(failure:SaveFailure,now:number):SaveFailure {
  return {...failure,attempts:0,retryAt:Math.max(now+AUTOSAVE_DELAY,failure.notBefore)};
}
export function autosaveDelay(failure:SaveFailure|null,now:number):number|null {
  if(!failure)return AUTOSAVE_DELAY;
  return failure.retryAt===null?null:Math.max(0,failure.retryAt-now);
}
/** Carry edits made during a save onto its confirmed result. Returns `saved` itself when nothing is pending.
 * Throws RevisionConflict if a pending edit overlaps another device's change merged by that save.
 */
export function rebaseDraft(submitted:LibrarySnapshot,current:LibrarySnapshot,saved:LibrarySnapshot):LibrarySnapshot {
  return current===submitted?saved:reconcileLibrary(submitted,current,saved);
}
