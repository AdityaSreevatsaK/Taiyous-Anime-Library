import { useRef, useState } from 'react';
import {readPersonalWorkbook} from '../domain/personalWorkbook';
import type {PersonalRow} from '../domain/personalImport';
import {PersonalWorkbookPanel} from './PersonalWorkbookPanel';
import { parseWorkbook, type WorkbookSheet } from '../domain/excelImport';
import { parseCsv, previewCsv, applyCsvSelection, type CsvMapping, type CsvTable } from '../domain/csvImport';
import { exportLibrary, importLibrary, MAX_IMPORT_BYTES, type LibrarySnapshot } from '../domain/library';
const SAMPLE='Title,Season,Status,Rating,Episodes\nThe Lantern Voyage,Season 1,Planned,,12\nThe Silver Orchard,Season 1,Completed,8,24';
export function downloadBackup(s:LibrarySnapshot) {
  const url=URL.createObjectURL(new Blob([exportLibrary(s)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='anime-library-backup.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function ImportTools({snapshot,localMode,onApply}:{snapshot:LibrarySnapshot;localMode:boolean;onApply:(s:LibrarySnapshot,fullRestore?:boolean)=>void}){
  const [table,setTable]=useState<CsvTable|null>(null);
  const [personal,setPersonal]=useState<PersonalRow[]|null>(null);
  const [sheets,setSheets]=useState<WorkbookSheet[]>([]);
  const [sheetIndex,setSheetIndex]=useState(0);
  const [reading,setReading]=useState(false);
  const readVersion=useRef(0);
  const [mapping,setMapping]=useState<CsvMapping>({title:0});
  const [restore,setRestore]=useState<LibrarySnapshot|null>(null);
  const [error,setError]=useState('');
  const [confirmed,setConfirmed]=useState(false);
  const [backupDone,setBackupDone]=useState(false);
  const [excluded,setExcluded]=useState<number[]>([]);
  function chooseTable(t:CsvTable){
    try{
      const find=(...names:string[])=>{const i=t.headers.findIndex(h=>names.includes(h.toLowerCase()));return i<0?undefined:i;};
      setMapping({title:find('title','anime','name')??0,...Object.fromEntries(Object.entries({season:find('season'),status:find('status'),rating:find('rating','score'),total:find('episodes','episode total')}).filter(([,v])=>v!==undefined))});
      setTable(t);setRestore(null);setExcluded([]);setError('');
    }catch(e){setError(e instanceof Error?e.message:'Invalid table');setTable(null);}
  }
  function sample(){
    ++readVersion.current;setReading(false);setSheets([]);setPersonal(null);
    try{chooseTable(parseCsv(SAMPLE));}catch(e){setError(String(e));}
  }
  async function read(file:File,kind:'csv'|'xlsx'|'json'){
    const version=++readVersion.current;
    setReading(true);setError('');setTable(null);setPersonal(null);setRestore(null);setSheets([]);setConfirmed(false);setBackupDone(false);
    try{
      if(file.size>MAX_IMPORT_BYTES)throw new Error('Import exceeds size limit');
      if(kind==='xlsx'){
        const custom=await readPersonalWorkbook(file);
        if(version!==readVersion.current)return;
        if(custom){setPersonal(custom);return;}
        const workbook=await parseWorkbook(file);
        if(version!==readVersion.current)return;
        setSheets(workbook);setSheetIndex(0);chooseTable(workbook[0]!.table);
      }else{
        const content=await file.text();
        if(version!==readVersion.current)return;
        if(kind==='csv')chooseTable(parseCsv(content));
        else setRestore(importLibrary(content));
      }
    }catch(e){if(version===readVersion.current)setError(e instanceof Error?e.message:'Unable to read file');}
    finally{if(version===readVersion.current)setReading(false);}
  }
  const preview=table?previewCsv(table,Object.fromEntries(Object.entries(mapping).filter(([,v])=>v!==undefined)) as unknown as CsvMapping,snapshot):[];
  const valid=preview.filter(r=>!r.errors.length&&!r.duplicate&&!excluded.includes(r.row));
  return <section className="import-panel" aria-label="Import and restore">
    <h2>Import your list</h2>
    <p>{localMode?'Import Excel (.xlsx) or CSV. Personal workbooks with Name, Rewatch Value, Ending, Personal Opinion, Koi Content and Status are detected automatically and all worksheets are combined. Other workbooks use column mapping. Files are parsed on this device.':'Try a fictional list. Real file import is disabled in development fixtures.'}</p>
    <button onClick={sample}>Load sample CSV</button>
    {localMode&&<div className="journal-form"><label>Excel or CSV file<input type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" onChange={e=>{const f=e.target.files?.[0];if(f)void read(f,f.name.toLowerCase().endsWith('.xlsx')?'xlsx':'csv');}}/></label>
      <label>Restore JSON backup<input type="file" accept=".json,application/json" onChange={e=>{const f=e.target.files?.[0];if(f)void read(f,'json');}}/></label></div>}
    {reading&&<p role="status">Reading spreadsheet…</p>}
    {sheets.length>0&&<label className="sheet-picker">Worksheet<select aria-label="Worksheet" value={sheetIndex} onChange={e=>{const index=Number(e.target.value);setSheetIndex(index);chooseTable(sheets[index]!.table);}}>{sheets.map((s,i)=><option key={i} value={i}>{s.name}</option>)}</select></label>}
    {error&&<p role="alert">{error}</p>}
    {personal&&<PersonalWorkbookPanel rows={personal} snapshot={snapshot} onApply={onApply}/>}
    {table&&<>
      <div className="journal-form">{(['title','season','status','rating','total'] as const).map(k=><label key={k}>{k==='total'?'Episode total':k[0]!.toUpperCase()+k.slice(1)}
        <select aria-label={'Map '+k} value={mapping[k]??''} onChange={e=>{const value=e.target.value;setMapping(old=>({...old,[k]:value===''?undefined:Number(value)}));setExcluded([]);}}>
          {k!=='title'&&<option value="">Ignore</option>}{table.headers.map((h,i)=><option key={i} value={i}>{h||'Column '+(i+1)}</option>)}
        </select></label>)}</div>
      <p>{valid.length} selected of {preview.length} rows. Explicit distinct seasons can be grouped. Ratings and status belong to the named season; unqualified rows belong to the franchise. Ambiguous or duplicate rows need review.</p>
      <ul className="import-rows">{preview.map(r=><li key={r.row}><label><input type="checkbox" disabled={r.duplicate||!!r.errors.length} checked={!r.duplicate&&!r.errors.length&&!excluded.includes(r.row)} onChange={e=>setExcluded(prev=>e.target.checked?prev.filter(n=>n!==r.row):[...prev,r.row])}/><span>{r.title||'Untitled'} · {r.errors.join('; ')||(r.duplicate?'Duplicate or ambiguous':r.action??'Ready')}</span></label></li>)}</ul>
      <button className="primary-action" disabled={!valid.length} onClick={()=>{try{onApply(applyCsvSelection(snapshot,preview,valid.map(r=>r.row),()=>crypto.randomUUID(),new Date().toISOString()));}catch(e){setError(e instanceof Error?e.message:'Import failed');}}}>Import selected rows</button>
    </>}
    {restore&&<div><p>Validated backup: {restore.entries.length} franchises, {restore.progress.length} progress records. Restoring replaces the current draft only; save separately to persist.</p>
      <button onClick={()=>{try{downloadBackup(snapshot);setBackupDone(true);}catch(e){setError(String(e));}}}>Download current backup</button>
      <label className="restore-confirm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I have kept the current backup and approve replacing this draft.</label>
      <button disabled={!confirmed||!backupDone} onClick={()=>onApply({...restore,revision:snapshot.revision},true)}>Restore validated backup</button></div>}
  </section>;
}
