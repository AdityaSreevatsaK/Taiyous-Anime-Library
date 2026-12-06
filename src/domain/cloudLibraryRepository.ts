import { exportLibrary, importLibrary, type LibrarySnapshot } from './library';
import { RevisionConflict, type LibraryRepository } from './libraryRepository';

export class SignInRequired extends Error {
  constructor(){super('Sign in with your authorised Hugging Face account.');}
}
async function check(response:Response){
  if(response.status===401)throw new SignInRequired();
  if(response.status===409)throw new RevisionConflict();
  if(response.status===429)throw new Error('Too many requests. Retry shortly; unsaved changes remain in your draft.');
  if(!response.ok)throw new Error(response.status===503?'Private cloud is not configured.':'Cloud request failed. No changes were confirmed.');
}
export class CloudLibraryRepository implements LibraryRepository {
  async load(){
    const response=await fetch('/api/library',{credentials:'same-origin',cache:'no-store'});
    await check(response);
    if(!response.headers.get('content-type')?.includes('application/json'))throw new Error('Private cloud is not configured.');
    return importLibrary(await response.text());
  }
  async save(expectedRevision:number,next:LibrarySnapshot){
    if(next.revision!==expectedRevision)throw new RevisionConflict();
    const response=await fetch('/api/library',{method:'PUT',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:exportLibrary(next)});
    await check(response);
    return importLibrary(await response.text());
  }
}
export async function signOut(allDevices=false){
  const response=await fetch(allDevices?'/api/auth/logout-all':'/api/auth/logout',{method:'POST',credentials:'same-origin',cache:'no-store'});
  await check(response);
}
