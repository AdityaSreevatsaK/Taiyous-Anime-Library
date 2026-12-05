import {useState} from 'react';
/** Display only allowlisted caller-supplied art; missing and failed images have an honest fallback. */
export function CoverImage({url,title,detail=false}:{url?:string;title:string;detail?:boolean}){
  const [failed,setFailed]=useState(false);
  if(!url||failed)return <span className="cover-unavailable">{detail?'No cover available':'No cover'}</span>;
  return <img src={url} alt={detail?title+' cover':''} className={detail?'detail-cover':'cover-image'}
    loading={detail?'eager':'lazy'} decoding="async" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>;
}
