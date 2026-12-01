import {decodeLibrary,exportLibrary,type LibrarySnapshot} from './library';
import {emptyProgress} from './progress';
import type {AnimeProgress,AnimeWatchStatus} from './types';
export interface PersonalRow{title:string;rewatchValue:string;ending:string;comment:string;romanceSource:string;status:string;favourite:boolean;source:string}
export const fields=['rewatchValue','ending','comment','romanceSource','status'] as const;
export type PersonalField=typeof fields[number];
export type PersonalGroup={key:string;title:string;rows:PersonalRow[];options:Record<PersonalField,string[]>;favourite:boolean;existingId?:string;ambiguous:boolean};
const norm=(s:string)=>s.trim().normalize('NFKC').toLowerCase();
export function romanceValue(value:string):boolean|undefined{
  if(['yes','yup','yeah','true','1'].includes(norm(value)))return true;
  if(['no','nope','false','0'].includes(norm(value)))return false;
  return undefined;
}
export function watchStatus(value:string):AnimeWatchStatus|undefined{
  switch(norm(value)){
    case 'completed':return 'completed';
    case 'started':case 'watching':return 'watching';
    case 'dropped':return 'dropped';
    case 'paused':case 'on hold':return 'paused';
    case 'planned':case 'plan to watch':case '':return 'planned';
    default:return undefined;
  }
}
export function previewPersonal(rows:PersonalRow[],snapshot:LibrarySnapshot):PersonalGroup[]{
  const grouped=new Map<string,PersonalRow[]>();
  for(const r of rows){const key=norm(r.title);if(!key)continue;grouped.set(key,[...(grouped.get(key)??[]),r]);}
  return Array.from(grouped,([key,group])=>{
    const matches=snapshot.entries.filter(a=>[a.title,...a.aliases].some(t=>norm(t)===key));
    const existing=matches.length===1?snapshot.progress.find(p=>p.animeId===matches[0]!.id):undefined;
    const options=Object.fromEntries(fields.map(f=>{
      const old=f==='status'?existing?.status:f==='romanceSource'?existing?.romanceSource??(existing?.romance===true?'Yes':existing?.romance===false?'No':undefined):existing?.[f];
      const values=[...(old?[String(old)]:[]),...group.map(r=>r[f]).filter(Boolean)];
      return [f,[...new Set(values)]];
    })) as Record<PersonalField,string[]>;
    // Equivalent status labels are not conflicts.
    options.status=options.status.filter((v,i,a)=>a.findIndex(x=>watchStatus(x)!==undefined&&watchStatus(x)===watchStatus(v)||x===v)===i);
    return {key,title:matches.length===1?matches[0]!.title:group[0]!.title,rows:group,options,favourite:!!existing?.favourite||group.some(r=>r.favourite),existingId:matches.length===1?matches[0]!.id:undefined,ambiguous:matches.length>1};
  });
}
export type Choices=Record<string,Partial<Record<PersonalField,string>>>;
export function applyPersonal(snapshot:LibrarySnapshot,rows:PersonalRow[],choices:Choices,id:()=>string,now:string):LibrarySnapshot{
  const groups=previewPersonal(rows,snapshot);
  const entries=[...snapshot.entries],progress=new Map(snapshot.progress.map(p=>[p.animeId,p]));
  const used=new Set<string>();
  for(const g of groups){
    if(g.ambiguous)throw new Error('Ambiguous existing title: '+g.title);
    const animeId=g.existingId??id();
    if(used.has(animeId))throw new Error('Multiple workbook titles match one existing franchise; reconcile aliases first');
    used.add(animeId);
    if(!g.existingId)entries.push({kind:'anime',id:animeId,title:g.title,aliases:[],genres:[],synopsis:'',seasons:[]});
    const old=progress.get(animeId)??emptyProgress(animeId);
    const result:AnimeProgress={...old,favourite:g.favourite,updatedAt:now};
    for(const f of fields){
      const options=g.options[f],value=options.length>1?choices[g.key]?.[f]:options[0];
      if(options.length>1&&(!value||!options.includes(value)))throw new Error('Resolve '+f+' conflict for '+g.title);
      if(value===undefined)continue;
      if(f==='status'){const status=watchStatus(value);if(!status)throw new Error('Unsupported status for '+g.title);result.status=status;}
      else if(f==='romanceSource'){result.romanceSource=value;result.romance=romanceValue(value);}
      else result[f]=value;
    }
    progress.set(animeId,result);
  }
  const next=decodeLibrary({...snapshot,entries,progress:[...progress.values()]});
  exportLibrary(next);return next;
}
