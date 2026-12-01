import {describe,it,expect} from 'vitest';
import {emptyLibrary,exportLibrary,importLibrary} from './library';
import {applyPersonal,previewPersonal,romanceValue,type PersonalRow} from './personalImport';
const row=(title:string,fields:Partial<PersonalRow>={}):PersonalRow=>({title,rewatchValue:'',ending:'',comment:'',romanceSource:'',status:'',favourite:false,source:'synthetic',...fields});
describe('personal workbook merge',()=>{
 it('merges duplicate names, keeps notes and favourite, never invents seasons or watched episodes',()=>{
  const rows=[row('Example',{status:'Completed',rewatchValue:'Yes',favourite:true}),row('EXAMPLE',{ending:'Safe',comment:'Original note',romanceSource:'Yup'}),row('Other',{romanceSource:'Idk'})];
  let n=0;const next=applyPersonal(emptyLibrary(),rows,{},()=>String(++n),'2026-11-29');
  expect(next.entries).toHaveLength(2);expect(next.entries[0]!.seasons).toEqual([]);
  expect(next.progress[0]).toMatchObject({status:'completed',rewatchValue:'Yes',ending:'Safe',comment:'Original note',romance:true,favourite:true,watchedEpisodeIds:[]});
  expect(next.progress[1]).toMatchObject({status:'planned',romanceSource:'Idk'});expect(next.progress[1]!.romance).toBeUndefined();
  expect(importLibrary(exportLibrary(next))).toEqual(next);
 });
 it('requires explicit conflicting status and romance choices',()=>{
  const rows=[row('Example',{status:'Completed',romanceSource:'No'}),row('example',{status:'Started',romanceSource:'Yup'})];
  expect(previewPersonal(rows,emptyLibrary())[0]!.options.status).toEqual(['Completed','Started']);
  expect(()=>applyPersonal(emptyLibrary(),rows,{},()=> 'id','2026-11-29')).toThrow('conflict');
  const next=applyPersonal(emptyLibrary(),rows,{example:{status:'Started',romanceSource:'Yup'}},()=> 'id','2026-11-29');
  expect(next.progress[0]).toMatchObject({status:'watching',romance:true});
  expect(romanceValue('Not yet.')).toBeUndefined();
 });
});
