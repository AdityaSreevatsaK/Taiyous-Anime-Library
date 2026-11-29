import { emptyLibrary, exportLibrary, importLibrary, type LibrarySnapshot } from './library';

export class RevisionConflict extends Error {
  constructor() { super('Library changed since it was loaded. Reload before retrying.'); }
}
export interface LibraryRepository {
  load(): Promise<LibrarySnapshot>;
  save(expectedRevision: number, next: LibrarySnapshot): Promise<LibrarySnapshot>;
}
export function prepareWrite(currentRevision: number, expectedRevision: number, next: LibrarySnapshot): string {
  if(currentRevision!==expectedRevision || next.revision!==expectedRevision) throw new RevisionConflict();
  if(!Number.isSafeInteger(currentRevision+1)) throw new Error('Revision exhausted');
  return exportLibrary({...next,revision:currentRevision+1});
}
export class MemoryLibraryRepository implements LibraryRepository {
  private value=exportLibrary(emptyLibrary());
  async load() { return importLibrary(this.value); }
  async save(expectedRevision: number,next: LibrarySnapshot) {
    this.value=prepareWrite(importLibrary(this.value).revision,expectedRevision,next);
    return importLibrary(this.value);
  }
}

/** Opt-in local adapter. Not an authenticated store; never automatically seed from a public demo. */
export class IndexedDbLibraryRepository implements LibraryRepository {
  constructor(private readonly databaseName='taiyou-anime-local-v1') {}
  private open(): Promise<IDBDatabase> {
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open(this.databaseName,1);
      request.onupgradeneeded=()=>request.result.createObjectStore('library');
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
      request.onblocked=()=>reject(new Error('Close other library tabs before upgrading.'));
    });
  }
  async load(): Promise<LibrarySnapshot> {
    const db=await this.open();
    try {
      return await new Promise<LibrarySnapshot>((resolve,reject)=>{
        const tx=db.transaction('library','readonly');
        const req=tx.objectStore('library').get('snapshot');
        req.onsuccess=()=>{try{resolve(req.result===undefined?emptyLibrary():importLibrary(req.result));}catch(e){reject(e);}};
        req.onerror=()=>reject(req.error);
        tx.onabort=()=>reject(tx.error);
      });
    } finally { db.close(); }
  }
  async save(expectedRevision: number,next: LibrarySnapshot): Promise<LibrarySnapshot> {
    const db=await this.open();
    try {
      return await new Promise<LibrarySnapshot>((resolve,reject)=>{
        const tx=db.transaction('library','readwrite');
        const store=tx.objectStore('library');
        let committed: LibrarySnapshot|undefined;
        tx.oncomplete=()=>committed?resolve(committed):reject(new Error('Missing commit result'));
        tx.onabort=()=>reject(tx.error??new Error('Write aborted'));
        tx.onerror=()=>reject(tx.error??new Error('Write failed'));
        const req=store.get('snapshot');
        req.onsuccess=()=>{
          try {
            const current=req.result===undefined?emptyLibrary():importLibrary(req.result);
            const text=prepareWrite(current.revision,expectedRevision,next);
            committed=importLibrary(text);
            store.put(text,'snapshot');
          } catch(e) { reject(e); tx.abort(); }
        };
      });
    } finally { db.close(); }
  }
}
