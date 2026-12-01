import {readWorkbookParts} from './excelImport';
import type {PersonalRow} from './personalImport';
const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const children=(e:Element|undefined,name:string)=>e?Array.from(e.children).filter(x=>x.localName===name):[];
const child=(e:Element|undefined,name:string)=>children(e,name)[0];
function parse(parts:Map<string,string>,path:string,required=true){
  const raw=parts.get(path);if(raw===undefined){if(required)throw new Error('Missing workbook part');return undefined;}
  if(/<!DOCTYPE|<!ENTITY/i.test(raw))throw new Error('Unsupported XML declaration');
  const doc=new DOMParser().parseFromString(raw,'application/xml');
  if(doc.getElementsByTagName('parsererror').length)throw new Error('Malformed workbook XML');
  return doc.documentElement;
}
function text(e:Element|undefined){return e?Array.from(e.getElementsByTagNameNS(NS,'t')).map(n=>n.textContent??'').join(''):'';}
const norm=(s:string)=>s.trim().toLowerCase();
const headers=['name','rewatch value','ending','personal opinion','koi content','status'] as const;
export async function readPersonalWorkbook(file:Blob):Promise<PersonalRow[]|null>{
  const parts=await readWorkbookParts(file,true);
  const workbook=parse(parts,'xl/workbook.xml')!;
  const relations=parse(parts,'xl/_rels/workbook.xml.rels')!;
  const targets=new Map(children(relations,'Relationship').filter(r=>r.getAttribute('TargetMode')!=='External').map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]));
  const shared=children(parse(parts,'xl/sharedStrings.xml',false),'si').map(text);
  const styles=parse(parts,'xl/styles.xml',false);
  const yellowFills=new Set(children(child(styles,'fills'),'fill').map((f,i)=>{
    const p=child(f,'patternFill'),colour=child(p,'fgColor');
    return p?.getAttribute('patternType')==='solid'&&(/^(?:FF)?FFFF00$/i.test(colour?.getAttribute('rgb')??'')||colour?.getAttribute('indexed')==='13')?i:-1;
  }).filter(i=>i>=0));
  const yellowStyles=new Set(children(child(styles,'cellXfs'),'xf').map((x,i)=>yellowFills.has(Number(x.getAttribute('fillId')??0))?i:-1).filter(i=>i>=0));
  const sheets=children(child(workbook,'sheets'),'sheet');if(!sheets.length||sheets.length>20)throw new Error('Invalid worksheet count');
  const records:PersonalRow[]=[];let matched=0,other=0;
  for(const sheet of sheets){
    const target=targets.get(sheet.getAttributeNS(REL,'id'));
    if(!target||target.includes('..')||target.includes('\\')||target.includes(':'))throw new Error('Unsupported worksheet relationship');
    const path=target.startsWith('/')?target.slice(1):'xl/'+target;
    const root=parse(parts,path)!;
    const rows=children(child(root,'sheetData'),'row');
    if(rows.length>2000)throw new Error('Too many worksheet rows');
    const values=rows.map(row=>{
      const cells=children(row,'c');const map=new Map<string,{value:string;yellow:boolean}>();
      for(const c of cells){
        const col=c.getAttribute('r')?.match(/^([A-Z]+)\d+$/)?.[1];if(!col)throw new Error('Invalid cell reference');
        const type=c.getAttribute('t'),raw=child(c,'v')?.textContent??'';
        let value=type==='s'?shared[Number(raw)]??'':type==='inlineStr'?text(child(c,'is')):type==='b'?raw==='1'?'true':'false':raw;
        value=value.trim();if(value.length>20000)throw new Error('Cell value too long');
        map.set(col,{value,yellow:yellowStyles.has(Number(c.getAttribute('s')??0))});
      }
      return {map,row:row.getAttribute('r')??''};
    });
    const first=values.find(r=>Array.from(r.map.values()).some(c=>c.value));
    if(!first)continue;
    const cols=new Map(Array.from(first.map,([col,c])=>[norm(c.value),col]));
    if(!headers.every(h=>cols.has(h))){other++;continue;}
    matched++;
    for(const row of values.slice(values.indexOf(first)+1)){
      const read=(h:typeof headers[number])=>row.map.get(cols.get(h)!)?.value??'';
      const title=read('name');if(!title)continue;
      records.push({title,rewatchValue:read('rewatch value'),ending:read('ending'),comment:read('personal opinion'),romanceSource:read('koi content'),status:read('status'),favourite:Array.from(row.map.values()).some(c=>c.yellow),source:(sheet.getAttribute('name')??'Sheet')+' row '+row.row});
      if(records.length>5000)throw new Error('Personal workbook exceeds 5000 records');
    }
  }
  if(!matched)return null;
  if(other)throw new Error('Every nonempty sheet must have the personal workbook headers');
  if(!records.length)throw new Error('No named anime rows');
  return records;
}
