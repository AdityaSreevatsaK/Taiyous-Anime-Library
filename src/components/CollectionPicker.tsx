import {useState} from 'react';
import type {AnimeCollection} from '../domain/types';
import {collectionUrl} from '../domain/libraryRoutes';

export function CollectionPicker({groups,selected,linked,onBrowse,onToggle,onCreate}:{
  groups:AnimeCollection[];selected:string[];linked:boolean;onBrowse:(id:string)=>void;
  onToggle:(id:string,include:boolean)=>void;onCreate:(title:string)=>void;
}){
  const [query,setQuery]=useState('');
  const [name,setName]=useState('');
  const needle=query.trim().normalize('NFKC').toLowerCase();
  const matches=groups.filter(group=>group.title.normalize('NFKC').toLowerCase().includes(needle));
  return <fieldset className="collections collection-picker">
    <legend>Collections</legend>
    {selected.length>0&&<div className="personal-tag-list">{groups.filter(g=>selected.includes(g.id)).map(group=><span className="personal-tag-chip" key={group.id}>
      {linked?<a href={collectionUrl(group.id)} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();onBrowse(group.id);}}}>{group.title}</a>:<button type="button" onClick={()=>onBrowse(group.id)}>{group.title}</button>}
    </span>)}</div>}
    {groups.length>5&&<label className="collection-search">Search collections<input type="search" value={query} maxLength={200} onChange={e=>setQuery(e.target.value)}/></label>}
    <div className="collection-options">
      {matches.map(group=><label key={group.id}><input type="checkbox" checked={selected.includes(group.id)} onChange={e=>onToggle(group.id,e.target.checked)}/>{group.parentId?'↳ ':''}{group.title}</label>)}
      {!matches.length&&<p className="management-note">{groups.length?'No matching collections.':'No collections yet.'}</p>}
    </div>
    <form className="compact-form collection-form" onSubmit={e=>{e.preventDefault();if(name.trim()){onCreate(name.trim());setName('');}}}>
      <label>New collection<input value={name} onChange={e=>setName(e.target.value)} required maxLength={200}/></label>
      <button type="submit" disabled={!name.trim()}>Create collection</button>
    </form>
  </fieldset>;
}
