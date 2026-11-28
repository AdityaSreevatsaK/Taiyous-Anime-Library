import { useState } from 'react';
import { parseCsv, previewCsv, applyCsvSelection, type CsvMapping, type CsvTable } from '../domain/csvImport';
import { exportLibrary, importLibrary, MAX_IMPORT_BYTES, type LibrarySnapshot } from '../domain/library';
const SAMPLE='Title,Season,Status,Rating,Episodes\nThe Lantern Voyage,Season 1,Planned,,12\nThe Silver Orchard,Season 1,Completed,8,24';
export function downloadBackup(s:LibrarySnapshot) {
  const url=URL.createObjectURL(new Blob([exportLibrary(s)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='anime-library-backup.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function ImportTools({snapshot,localMode,onApply}:{snapshot:LibrarySnapshot;localMode:boolean;onApply:(s:LibrarySnapshot)=>void}){
  const [table,setTable]=useState<CsvTable|null>(null);
  const [mapping,setMapping]=useState<CsvMapping>({title:0});
  const [restore,setRestore]=useState<LibrarySnapshot|null>(null);
  const [error,setError]=useState('');
  const [confirmed,setConfirmed]=useState(false);
  const [backupDone,setBackupDone]=useState(false);
  const [excluded,setExcluded]=useState<number[]>([]);
  function readCsv(text:string){
    try{
      const t=parseCsv(text);
      const find=(...names:string[])=>{const i=t.headers.findIndex(h=>names.includes(h.toLowerCase()));return i<0?undefined:i;};
      setMapping({title:find('title','anime','name')??0,...Object.fromEntries(Object.entries({season:find('season'),status:find('status'),rating:find('rating','score'),total:find('episodes','episode total')}).filter(([,v])=>v!==undefined))});
      setTable(t);setRestore(null);setExcluded([]);setError('');
    }catch(e){setError(e instanceof Error?e.message:'Invalid CSV');setTable(null);}
  }
  async function read(file:File,kind:'csv'|'json'){
    setError('');setTable(null);setRestore(null);setConfirmed(false);setBackupDone(false);
    try{
      if(file.size>MAX_IMPORT_BYTES)throw new Error('Import exceeds size limit');
      const content=await file.text();
      if(kind==='csv')readCsv(content);
      else setRestore(importLibrary(content));
    }catch(e){setError(e instanceof Error?e.message:'Unable to read file');}
  }
  const preview=table?previewCsv(table,Object.fromEntries(Object.entries(mapping).filter(([,v])=>v!==undefined)) as unknown as CsvMapping,snapshot):[];
  const valid=preview.filter(r=>!r.errors.length&&!r.duplicate&&!excluded.includes(r.row));
  return <section className="import-panel" aria-label="Import and restore">
    <h2>Import your list</h2>
    <p>{localMode?'Import CSV exported from Excel. Map columns, review duplicates and select rows. Native XLSX support is pending.':'Try a fictional list. Real file import is disabled in the public demo.'}</p>
    <button onClick={()=>readCsv(SAMPLE)}>Load sample CSV</button>
    {localMode&&<div className="journal-form"><label>CSV file<input type="file" accept=".csv,text/csv" onChange={e=>{const f=e.target.files?.[0];if(f)void read(f,'csv');}}/></label>
      <label>Restore JSON backup<input type="file" accept=".json,application/json" onChange={e=>{const f=e.target.files?.[0];if(f)void read(f,'json');}}/></label></div>}
    {error&&<p role="alert">{error}</p>}
    {table&&<>
      <div className="journal-form">{(['title','season','status','rating','total'] as const).map(k=><label key={k}>{k==='total'?'Episode total':k[0]!.toUpperCase()+k.slice(1)}
        <select aria-label={'Map '+k} value={mapping[k]??''} onChange={e=>{const value=e.target.value;setMapping(old=>({...old,[k]:value===''?undefined:Number(value)}));setExcluded([]);}}>
          {k!=='title'&&<option value="">Ignore</option>}{table.headers.map((h,i)=><option key={i} value={i}>{h||'Column '+(i+1)}</option>)}
        </select></label>)}</div>
      <p>{valid.length} selected of {preview.length} rows. Duplicate titles require manual reconciliation.</p>
      <ul className="import-rows">{preview.map(r=><li key={r.row}><label><input type="checkbox" disabled={r.duplicate||!!r.errors.length} checked={!r.duplicate&&!r.errors.length&&!excluded.includes(r.row)} onChange={e=>setExcluded(prev=>e.target.checked?prev.filter(n=>n!==r.row):[...prev,r.row])}/><span>{r.title||'Untitled'} · {r.errors.join('; ')||(r.duplicate?'Duplicate':'Ready')}</span></label></li>)}</ul>
      <button className="primary-action" disabled={!valid.length} onClick={()=>{try{onApply(applyCsvSelection(snapshot,preview,valid.map(r=>r.row),()=>crypto.randomUUID(),new Date().toISOString()));}catch(e){setError(e instanceof Error?e.message:'Import failed');}}}>Import selected rows</button>
    </>}
    {restore&&<div><p>Validated backup: {restore.entries.length} franchises, {restore.progress.length} progress records. Restoring replaces the current draft only; save separately to persist.</p>
      <button onClick={()=>{try{downloadBackup(snapshot);setBackupDone(true);}catch(e){setError(String(e));}}}>Download current backup</button>
      <label className="restore-confirm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I have kept the current backup and approve replacing this draft.</label>
      <button disabled={!confirmed||!backupDone} onClick={()=>onApply({...restore,revision:snapshot.revision})}>Restore validated backup</button></div>}
  </section>;
}
