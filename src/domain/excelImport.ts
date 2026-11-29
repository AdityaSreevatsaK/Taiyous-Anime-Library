import { MAX_IMPORT_BYTES } from './library';
import type { CsvTable } from './csvImport';

export interface WorkbookSheet {name:string;table:CsvTable}
const MAX_EXPANDED=12_000_000,MAX_ENTRIES=200,MAX_SHEETS=20;
/** Inspect ZIP structure and stream-inflate each member under a bounded budget before library parsing.
 * Restrict imports to standard, non-encrypted, non-ZIP64 XLSX archives.
 */
export async function readWorkbookParts(file:Blob,capture=false):Promise<Map<string,string>>{
  const parts=new Map<string,string>();
  if(file.size>MAX_IMPORT_BYTES||file.size<22)throw new Error('Invalid Excel file size');
  const bytes=new Uint8Array(await file.arrayBuffer()),view=new DataView(bytes.buffer);
  const u16=(o:number)=>view.getUint16(o,true),u32=(o:number)=>view.getUint32(o,true);
  let end=-1;
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--){
    if(u32(i)===0x06054b50&&i+22+u16(i+20)===bytes.length){end=i;break;}
  }
  if(end<0||u16(end+4)!==0||u16(end+6)!==0||u16(end+8)!==u16(end+10))throw new Error('Unsupported Excel ZIP directory');
  const count=u16(end+10),size=u32(end+12),offset=u32(end+16);
  if(!count||count>MAX_ENTRIES||offset+size!==end)throw new Error('Invalid Excel ZIP bounds');
  let at=offset,total=0;
  const names=new Set<string>(),ranges:[number,number][]=[];
  for(let i=0;i<count;i++){
    if(at+46>end||u32(at)!==0x02014b50)throw new Error('Malformed Excel ZIP directory');
    const flags=u16(at+8),method=u16(at+10),compressed=u32(at+20),expanded=u32(at+24),nameLen=u16(at+28),extra=u16(at+30),comment=u16(at+32),local=u32(at+42);
    const next=at+46+nameLen+extra+comment;
    if(next>end||flags&1||![0,8].includes(method)||u16(at+34)!==0||compressed===0xffffffff||expanded===0xffffffff)throw new Error('Unsupported Excel ZIP entry');
    const nameBytes=bytes.slice(at+46,at+46+nameLen);
    const name=new TextDecoder('utf-8',{fatal:true}).decode(nameBytes);
    if(!name||name.startsWith('/')||name.includes('\\')||name.split('/').includes('..')||names.has(name))throw new Error('Unsafe Excel ZIP member');
    names.add(name);
    if(local+30>offset||u32(local)!==0x04034b50||u16(local+6)!==flags||u16(local+8)!==method)throw new Error('Invalid Excel local header');
    const localNameLen=u16(local+26),localExtra=u16(local+28),start=local+30+localNameLen+localExtra;
    if(localNameLen!==nameLen||!nameBytes.every((v,j)=>v===bytes[local+30+j])||start+compressed>offset)throw new Error('Excel ZIP member mismatch');
    if(!(flags&8)&&(u32(local+18)!==compressed||u32(local+22)!==expanded))throw new Error('Excel ZIP sizes mismatch');
    if((flags&8)&&((u32(local+18)!==0&&u32(local+18)!==compressed)||(u32(local+22)!==0&&u32(local+22)!==expanded)))throw new Error('Excel ZIP descriptor mismatch');
    ranges.push([local,start+compressed]);
    total+=expanded;
    if(total>MAX_EXPANDED)throw new Error('Excel expanded size limit exceeded');
    if(method===0&&compressed!==expanded)throw new Error('Excel stored entry size mismatch');
    const keep=capture&&name.endsWith('.xml')||capture&&name.endsWith('.rels');
    const decoder=new TextDecoder('utf-8',{fatal:true});let content='';
    if(method===0&&keep)content=decoder.decode(bytes.slice(start,start+compressed));
    if(method===8){
      const reader=file.slice(start,start+compressed).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      let actual=0;
      try{
        while(true){const result=await reader.read();if(result.done)break;
          actual+=result.value.byteLength;
          if(actual>expanded||actual>MAX_EXPANDED){await reader.cancel();throw new Error('Excel decompression limit exceeded');}
          if(keep)content+=decoder.decode(result.value,{stream:true});
        }
      }finally{reader.releaseLock();}
      if(actual!==expanded)throw new Error('Excel expanded size mismatch');
      if(keep)content+=decoder.decode();
    }
    if(keep)parts.set(name,content);
    at=next;
  }
  if(at!==end||!names.has('[Content_Types].xml')||!names.has('xl/workbook.xml'))throw new Error('Not a supported XLSX workbook');
  ranges.sort((a,b)=>a[0]-b[0]);
  for(let i=1;i<ranges.length;i++)if(ranges[i]![0]<ranges[i-1]![1])throw new Error('Overlapping Excel ZIP entries');
  return parts;
}
export async function validateWorkbookZip(file:Blob):Promise<void>{await readWorkbookParts(file);}
function cell(v:unknown):string{
  if(v===null||v===undefined)return '';
  if(v instanceof Date)return v.toISOString();
  if(typeof v==='string'||typeof v==='number'||typeof v==='boolean')return String(v);
  throw new Error('Unsupported Excel cell value');
}
export function sheetToTable(data:unknown[][]):CsvTable{
  if(!data.length||data.length>1001||data.some(r=>r.length>40))throw new Error('Worksheet must contain at most 1000 data rows and 40 columns');
  const width=data.reduce((n,r)=>Math.max(n,r.length),0);
  if(!width)throw new Error('Missing worksheet headers');
  const rows=data.map(r=>Array.from({length:width},(_,i)=>cell(r[i])));
  const headers=rows.shift()!.map(s=>s.trim());
  if(!headers.some(Boolean))throw new Error('Missing worksheet headers');
  return {headers,rows:rows.filter(r=>r.some(v=>v.trim()))};
}
export async function parseWorkbook(file:File):Promise<WorkbookSheet[]>{
  await validateWorkbookZip(file);
  const {default:readExcelFile}=await import('read-excel-file/browser');
  const workbook=await readExcelFile(file);
  if(!workbook.length||workbook.length>MAX_SHEETS)throw new Error('Invalid number of worksheets');
  const sheets:WorkbookSheet[]=[];
  for(const sheet of workbook){
    if(!sheet.data.length||!sheet.data.some(row=>row.some(v=>v!==null&&v!==undefined&&String(v).trim())))continue;
    sheets.push({name:sheet.sheet,table:sheetToTable(sheet.data)});
  }
  if(!sheets.length)throw new Error('No non-empty worksheets found');
  return sheets;
}
