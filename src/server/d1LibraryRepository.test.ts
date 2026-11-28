import { describe,expect,it } from 'vitest';
import { emptyLibrary } from '../domain/library';
import { RevisionConflict } from '../domain/libraryRepository';
import { D1LibraryRepository,type D1Binding,type D1Statement } from './d1LibraryRepository';

/** Models statement semantics only. Real D1 integration remains a separate release gate. */
class MockD1 implements D1Binding {
  rows=new Map<string,{revision:number;snapshot:string}>();
  prepare(sql:string):D1Statement {
    let values:(string|number)[]=[];
    const statement:D1Statement={
      bind:(...v)=>{values=v;return statement;},
      first:async <T>()=>(this.rows.get(String(values[0]))??null) as T|null,
      run:async ()=>{
        if(sql.startsWith('INSERT')){
          const [owner,revision,snapshot]=values;
          if(this.rows.has(String(owner)))return {success:true,meta:{changes:0}};
          this.rows.set(String(owner),{revision:Number(revision),snapshot:String(snapshot)});
        }else{
          const [revision,snapshot,owner,expected]=values;
          if(this.rows.get(String(owner))?.revision!==expected)return {success:true,meta:{changes:0}};
          this.rows.set(String(owner),{revision:Number(revision),snapshot:String(snapshot)});
        }
        return {success:true,meta:{changes:1}};
      }
    };
    return statement;
  }
}
describe('D1 adapter',()=>{
  it('guards initial and subsequent writes and isolates owner subjects',async()=>{
    const db=new MockD1(),a=new D1LibraryRepository(db,'owner-a'),b=new D1LibraryRepository(db,'owner-b');
    const saved=await a.save(0,emptyLibrary());
    expect(saved.revision).toBe(1);
    await expect(a.save(0,emptyLibrary())).rejects.toBeInstanceOf(RevisionConflict);
    expect((await b.load()).revision).toBe(0);
    expect((await a.save(1,saved)).revision).toBe(2);
    await expect(a.save(1,saved)).rejects.toBeInstanceOf(RevisionConflict);
    expect((await a.load()).revision).toBe(2);
  });
});
