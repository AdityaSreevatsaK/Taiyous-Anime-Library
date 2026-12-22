import { exportLibrary, importLibrary, type LibrarySnapshot } from './library';
import { RevisionConflict, type LibraryRepository } from './libraryRepository';

export class SignInRequired extends Error {
  constructor(){super('Sign in with your authorised Hugging Face account.');}
}
/** A failure that may succeed unchanged later. Never used for conflicts or sign-in. */
export class TransientFailure extends Error {
  readonly retryAfterSeconds:number;
  constructor(message:string,retryAfterSeconds=0){super(message);this.retryAfterSeconds=retryAfterSeconds;}
}
function retryAfter(response:Response,fallback:number){
  const raw=response.headers.get('Retry-After');
  return raw&&/^\d+$/.test(raw)?Math.min(Number(raw),600):fallback;
}
/** One limit for a whole library request, including its reply body. A save sends and receives the full
 * snapshot, so the largest allowed one (1.5 MB each way) takes about 60 s on a 400 kbit/s link.
 */
export const LIBRARY_TIMEOUT=90_000;
const SIGN_OUT_TIMEOUT=15_000;
/** Aborting rejects a pending fetch or body read, which `reach` reports as a temporary failure. */
async function withTimeout<T>(limit:number,work:(signal:AbortSignal)=>Promise<T>):Promise<T>{
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),limit);
  try{return await work(controller.signal);}finally{clearTimeout(timer);}
}
/** fetch and body reads reject when the connection drops or times out; the write may or may not have been applied. */
async function reach<T>(work:Promise<T>):Promise<T>{
  try{return await work;}catch{throw new TransientFailure('Private cloud could not be reached. No changes were confirmed.');}
}
async function check(response:Response){
  if(response.status===401)throw new SignInRequired();
  if(response.status===409)throw new RevisionConflict();
  if(response.status===429)throw new TransientFailure('Too many requests. Retry shortly; unsaved changes remain in your draft.',retryAfter(response,60));
  if(response.status===503){
    // The API uses 503 both for missing configuration and for temporary service failures.
    if((await reach(response.text())).includes('not configured'))throw new Error('Private cloud is not configured.');
    throw new TransientFailure('Private cloud is temporarily unavailable. No changes were confirmed.',retryAfter(response,0));
  }
  if(response.status>=500)throw new TransientFailure('Cloud request failed. No changes were confirmed.',retryAfter(response,0));
  if(!response.ok)throw new Error('Cloud request failed. No changes were confirmed.');
}
export class CloudLibraryRepository implements LibraryRepository {
  async load(){
    return withTimeout(LIBRARY_TIMEOUT,async signal=>{
      const response=await reach(fetch('/api/library',{credentials:'same-origin',cache:'no-store',signal}));
      await check(response);
      if(!response.headers.get('content-type')?.includes('application/json'))throw new Error('Private cloud is not configured.');
      return importLibrary(await reach(response.text()));
    });
  }
  async save(expectedRevision:number,next:LibrarySnapshot){
    if(next.revision!==expectedRevision)throw new RevisionConflict();
    const body=exportLibrary(next);
    return withTimeout(LIBRARY_TIMEOUT,async signal=>{
      const response=await reach(fetch('/api/library',{method:'PUT',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body,signal}));
      await check(response);
      return importLibrary(await reach(response.text()));
    });
  }
}
export async function signOut(allDevices=false){
  await withTimeout(SIGN_OUT_TIMEOUT,async signal=>{
    const response=await reach(fetch(allDevices?'/api/auth/logout-all':'/api/auth/logout',{method:'POST',credentials:'same-origin',cache:'no-store',signal}));
    await check(response);
  });
}
