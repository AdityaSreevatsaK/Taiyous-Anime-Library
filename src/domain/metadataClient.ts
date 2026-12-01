import type {MetadataCandidate} from './metadata';
export async function metadataRequest<T>(path:'search'|'detail',body:{query:string}|{externalId:number},signal?:AbortSignal):Promise<T>{
  const response=await fetch('/api/metadata/'+path,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});
  if(!response.ok)throw new Error(response.status===429?'Metadata rate limit. Resume after one minute.':response.status===401?'Sign in again to look up metadata.':'Metadata provider unavailable.');
  return await response.json() as T;
}
export async function searchMetadata(query:string,signal?:AbortSignal){return (await metadataRequest<{results:MetadataCandidate[]}>('search',{query},signal)).results;}
export async function detailMetadata(externalId:number,signal?:AbortSignal){return (await metadataRequest<{result:MetadataCandidate}>('detail',{externalId},signal)).result;}
