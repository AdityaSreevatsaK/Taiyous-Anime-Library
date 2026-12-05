import {useState} from 'react';
/** A locally rendered title jacket, not stored provider art. Also handles failed image requests. */
export function TitleCover({title}:{title:string}){
  const variant=Array.from(title).reduce((sum,c)=>(sum*31+c.codePointAt(0)!)>>>0,0)%4;
  return <span className={'title-cover title-cover-'+variant} role="img" aria-label={title+' · generic title cover; original artwork unavailable'}>
    <span className="title-cover-mark" aria-hidden="true"><img src="/branding/favicon.svg" alt="" loading="lazy"/></span>
    <span className="title-cover-rule" aria-hidden="true"/>
    <strong className="title-cover-name">{title}</strong>
    <span className="title-cover-rule" aria-hidden="true"/>
    <small className="title-cover-edition">TAIYOU'S · ANIME</small>
    <small className="title-cover-label">Title cover</small>
  </span>;
}
/** Display only allowlisted caller-supplied art; never substitute an unrelated anime's artwork. */
export function CoverImage({url,title,detail=false}:{url?:string;title:string;detail?:boolean}){
  const [failed,setFailed]=useState(false);
  if(!url||failed)return <TitleCover title={title}/>;
  return <img src={url} alt={detail?title+' cover':''} className={detail?'detail-cover':'cover-image'}
    loading={detail?'eager':'lazy'} decoding="async" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>;
}
