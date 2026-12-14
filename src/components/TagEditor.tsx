import {useState} from 'react';
import {tagUrl} from '../domain/libraryRoutes';
export function TagEditor({tags,availableTags,onChange,onBrowse,linked}:{tags:string[];availableTags:string[];onChange:(tags:string[])=>void;onBrowse:(tag:string)=>void;linked:boolean}) {
  const [draft,setDraft]=useState('');
  const key=(s:string)=>s.normalize('NFKC').trim().toLocaleLowerCase();
  const keys=new Set(tags.map(key));
  const additions=draft.split(',').map(t=>t.trim()).filter(Boolean);
  const next=[...tags];
  for(const tag of additions){if(!keys.has(key(tag))&&tag.length<=500&&next.length<500){keys.add(key(tag));next.push(tag);}}
  const suggestions=draft.trim()&&!draft.includes(',')?availableTags.filter(tag=>!tags.some(existing=>key(existing)===key(tag))&&key(tag).includes(key(draft))).slice(0,8):[];
  return <div className="tags-editor">
    <span className="tag-editor-label">Personal tags</span>
    <div className="personal-tag-list">{tags.map((tag,index)=><span key={index+':'+tag} className="personal-tag-chip">
      {linked?<a href={tagUrl(tag)} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();onBrowse(tag);}}}>{tag}</a>:<button type="button" onClick={()=>onBrowse(tag)}>{tag}</button>}
      <button type="button" aria-label={'Remove tag '+tag} onClick={()=>onChange(tags.filter((_,i)=>i!==index))}>×</button>
    </span>)}</div>
    <div className="tags-row"><input type="text" aria-label="Add personal tags" value={draft} maxLength={500} autoComplete="off" placeholder="Add a tag…" onChange={e=>setDraft(e.target.value)}
      onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(next.length>tags.length){onChange(next);setDraft('');}}}}/>
      <button type="button" className="save-tags" disabled={next.length===tags.length} onClick={()=>{onChange(next);setDraft('');}}>Add tags</button>
    </div>
    {suggestions.length>0&&<div className="tag-suggestions" role="group" aria-label="Suggested existing tags">{suggestions.map(tag=><button type="button" key={tag} onClick={()=>setDraft(tag)}>{tag}</button>)}</div>}
  </div>;
}
