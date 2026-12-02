import type { MetadataCandidate } from './metadata';

function wait(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve,reject)=>{
    signal?.throwIfAborted();
    const abort=()=>{clearTimeout(timer);reject(signal?.reason);};
    const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},ms);
    signal?.addEventListener('abort',abort,{once:true});
  });
}
export async function metadataRequest<T>(path:'search'|'detail',body:{query:string}|{externalId:number},signal?:AbortSignal):Promise<T>{
  for(let attempt=0;;attempt++){
    let response: Response;
    try {
      response=await fetch('/api/metadata/'+path,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});
    } catch(error) {
      if(signal?.aborted||attempt>=3)throw error;
      await wait(2000*2**attempt,signal);continue;
    }
    if(response.ok)return await response.json() as T;
    const limited=response.status===429;
    if(attempt>=4||(!limited&&response.status<500))throw new Error(response.status===401?'Sign in again to look up metadata.':'Metadata lookup paused. Resume to retry.');
    const raw=response.headers.get('Retry-After');
    const seconds=raw&&/^\d+$/.test(raw)?Number(raw):(limited?60:2**attempt);
    if(seconds>600)throw new Error('Provider requested a longer pause. Resume later.');
    await wait(Math.max(1,seconds)*1000,signal);
  }
}
export async function searchMetadata(query:string,signal?:AbortSignal){return (await metadataRequest<{results:MetadataCandidate[]}>('search',{query},signal)).results;}
export async function detailMetadata(externalId:number,signal?:AbortSignal){return (await metadataRequest<{result:MetadataCandidate}>('detail',{externalId},signal)).result;}
