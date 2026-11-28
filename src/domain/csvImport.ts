import { addAnime, type AddAnime, type IdFactory } from './catalogueCommands';
import { MAX_IMPORT_BYTES, type LibrarySnapshot } from './library';
import type { AnimeWatchStatus } from './types';

const MAX_ROWS=1000, MAX_COLUMNS=40;
const STATUS: Record<string,AnimeWatchStatus>={planned:'planned','plan to watch':'planned',watching:'watching',completed:'completed',paused:'paused','on hold':'paused',dropped:'dropped'};
export interface CsvMapping { title: number; season?: number; total?: number; status?: number; rating?: number }
export interface CsvTable { headers: string[]; rows: string[][] }
export interface CsvPreviewRow { row: number; title: string; entry?: AddAnime; errors: string[]; duplicate: boolean }
/** Parse comma-separated UTF-8 text, including BOM, CRLF, escaped quotes and embedded newlines. */
export function parseCsv(raw: string): CsvTable {
  if(new TextEncoder().encode(raw).byteLength>MAX_IMPORT_BYTES) throw new Error('CSV size limit exceeded');
  const text=raw.replace(/^\uFEFF/,'');
  const rows:string[][]=[];
  let row:string[]=[],field='',quoted=false,closed=false;
  const finishField=()=>{row.push(field);if(row.length>MAX_COLUMNS)throw new Error('Too many CSV columns');field='';closed=false;};
  const finishRow=()=>{finishField();if(row.some(x=>x.trim()))rows.push(row);if(rows.length>MAX_ROWS+1)throw new Error('Too many CSV rows');row=[];};
  for(let i=0;i<text.length;i++){
    const c=text[i]!;
    if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=c;continue;}
    if(c===','){finishField();continue;}
    if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;finishRow();continue;}
    if(closed) throw new Error('Unexpected text after quoted CSV field');
    if(c==='"'){if(field!=='')throw new Error('Unexpected quote');quoted=true;continue;}
    field+=c;
  }
  if(quoted)throw new Error('Unclosed quoted CSV field');
  if(field||row.length||closed)finishRow();
  const headers=rows.shift();
  if(!headers||!headers.length)throw new Error('Missing CSV headers');
  if(rows.some(r=>r.length!==headers.length))throw new Error('Inconsistent CSV column count');
  return {headers:headers.map(x=>x.trim()),rows};
}
export function previewCsv(table: CsvTable, mapping: CsvMapping, snapshot: LibrarySnapshot): CsvPreviewRow[] {
  for(const col of Object.values(mapping))if(!Number.isInteger(col)||col<0||col>=table.headers.length)throw new Error('Invalid column mapping');
  const norm=(s:string)=>s.trim().normalize('NFKC').toLowerCase();
  const existing=new Set(snapshot.entries.flatMap(x=>[x.title,...x.aliases]).map(norm));
  const seen=new Set<string>();
  return table.rows.map((row,i)=>{
    const get=(col:number|undefined)=>col===undefined?'':(row[col]??'').trim();
    const title=get(mapping.title),seasonTitle=get(mapping.season),rawTotal=get(mapping.total),rawRating=get(mapping.rating),rawStatus=norm(get(mapping.status));
    const errors:string[]=[];
    if(!title||title.length>4096)errors.push('Invalid title');
    if(seasonTitle.length>4096)errors.push('Invalid season title');
    const total=rawTotal===''?null:Number(rawTotal);
    if(total!==null&&(!/^\d+$/.test(rawTotal)||!Number.isSafeInteger(total)||total<0||total>100000))errors.push('Invalid episode total');
    const rating=rawRating===''?undefined:Number(rawRating);
    if(rating!==undefined&&(!/^\d+$/.test(rawRating)||!Number.isInteger(rating)||rating<1||rating>10))errors.push('Invalid rating');
    const status=rawStatus?Object.hasOwn(STATUS,rawStatus)?STATUS[rawStatus]:undefined:'planned';
    if(!status)errors.push('Unknown watch status');
    const key=norm(title),duplicate=existing.has(key)||seen.has(key);seen.add(key);
    return {row:i+2,title,duplicate,errors,entry:errors.length?undefined:{title,seasonTitle:seasonTitle||undefined,total,rating,status}};
  });
}
/** Never auto-merge ambiguous title matches or accept a partially invalid selection. */
export function applyCsvSelection(snapshot: LibrarySnapshot, preview: CsvPreviewRow[], rows: readonly number[], id: IdFactory, now: string): LibrarySnapshot {
  const selected=new Set(rows);
  if(selected.size!==rows.length)throw new Error('Duplicate selected row');
  const candidates=preview.filter(x=>selected.has(x.row));
  if(candidates.length!==selected.size||candidates.some(x=>x.duplicate||x.errors.length||!x.entry))throw new Error('Resolve invalid or duplicate rows first');
  const normal=(s:string)=>s.trim().normalize('NFKC').toLowerCase();
  const seen=new Set(snapshot.entries.flatMap(x=>[x.title,...x.aliases]).map(normal));
  let next=snapshot;
  for(const x of candidates){
    const entry=x.entry!,key=normal(entry.title);
    if(seen.has(key))throw new Error('Catalogue changed; refresh preview');
    seen.add(key);next=addAnime(next,entry,id,now);
  }
  return next;
}
