import {useState} from 'react';
import {applyPersonal,previewPersonal,fields,type PersonalRow,type Choices,type PersonalField} from '../domain/personalImport';
import type {LibrarySnapshot} from '../domain/library';
const labels:Record<PersonalField,string>={rewatchValue:'Rewatch Value',ending:'Ending',comment:'Personal Opinion',romanceSource:'Romance Tag (source value)',status:'Watch Status'};
export function PersonalWorkbookPanel({rows,snapshot,onApply}:{rows:PersonalRow[];snapshot:LibrarySnapshot;onApply:(s:LibrarySnapshot)=>void}){
  const [choices,setChoices]=useState<Choices>({});const [error,setError]=useState('');
  const groups=previewPersonal(rows,snapshot);
  const conflicts=groups.filter(g=>g.ambiguous||fields.some(f=>g.options[f].length>1));
  const unresolved=conflicts.some(g=>g.ambiguous||fields.some(f=>g.options[f].length>1&&!g.options[f].includes(choices[g.key]?.[f]??'')));
  return <section aria-label="Personal workbook preview">
    <h3>All worksheets · personal anime workbook</h3>
    <p>{rows.length} rows · {groups.length} unique titles · {groups.filter(g=>g.favourite).length} favourites · {conflicts.length} titles needing review</p>
    <p>Blank status defaults to Plan to Watch for new anime. Uncertain romance values remain unspecified; original text is retained. No episodes are marked watched.</p>
    {conflicts.map(g=><div className="journal-form" key={g.key}><strong>{g.title}</strong>{g.ambiguous?<p>Multiple existing entries match. Reconcile before import.</p>:fields.filter(f=>g.options[f].length>1).map(f=><label key={f}>{labels[f]}<select value={choices[g.key]?.[f]??''} onChange={e=>setChoices(old=>({...old,[g.key]:{...old[g.key],[f]:e.target.value}}))}><option value="">Choose a value</option>{g.options[f].map(v=><option key={v} value={v}>{v}</option>)}</select></label>)}</div>)}
    <details><summary>Review all titles</summary><ul className="import-rows">{groups.map(g=><li key={g.key}>{g.title} · {g.existingId?'Merge existing':'New'}{g.favourite?' · Favourite':''} · {g.rows.length} source row(s)</li>)}</ul></details>
    {error&&<p role="alert">{error}</p>}
    <button className="primary-action" disabled={unresolved} onClick={()=>{try{onApply(applyPersonal(snapshot,rows,choices,()=>crypto.randomUUID(),new Date().toISOString()));}catch(e){setError(e instanceof Error?e.message:'Import failed');}}}>Import all {groups.length} titles</button>
  </section>;
}
