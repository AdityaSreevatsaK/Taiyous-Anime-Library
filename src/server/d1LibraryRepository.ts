import { emptyLibrary, importLibrary, type LibrarySnapshot } from '../domain/library';
import { prepareWrite, RevisionConflict, type LibraryRepository } from '../domain/libraryRepository';

/** Structural subset of the Pages D1 binding; no browser-side transport or credentials. */
export interface D1Statement {
  bind(...values: (string|number)[]): D1Statement;
  first<T>(): Promise<T|null>;
  run(): Promise<{success:boolean;meta:{changes:number}}>;
}
export interface D1Binding { prepare(sql:string): D1Statement }
export class D1LibraryRepository implements LibraryRepository {
  /** Caller MUST supply the server-verified immutable owner subject, never a request body value. */
  constructor(private readonly db:D1Binding,private readonly subject:string){
    if(!subject.trim()||subject.length>200)throw new Error('Invalid owner subject');
  }
  async load():Promise<LibrarySnapshot>{
    const row=await this.db.prepare('SELECT revision, snapshot FROM anime_library WHERE owner_subject = ?').bind(this.subject).first<{revision:number;snapshot:string}>();
    if(!row)return emptyLibrary();
    const snapshot=importLibrary(row.snapshot);
    if(snapshot.revision!==row.revision)throw new Error('Stored revision mismatch');
    return snapshot;
  }
  async save(expectedRevision:number,next:LibrarySnapshot):Promise<LibrarySnapshot>{
    const text=prepareWrite(expectedRevision,expectedRevision,next);
    const updated=importLibrary(text);
    const result=expectedRevision===0
      ?await this.db.prepare('INSERT INTO anime_library (owner_subject, revision, snapshot) VALUES (?, ?, ?) ON CONFLICT(owner_subject) DO NOTHING').bind(this.subject,updated.revision,text).run()
      :await this.db.prepare('UPDATE anime_library SET revision = ?, snapshot = ? WHERE owner_subject = ? AND revision = ?').bind(updated.revision,text,this.subject,expectedRevision).run();
    if(!result.success)throw new Error('Database write failed');
    if(result.meta.changes!==1)throw new RevisionConflict();
    return updated;
  }
}
