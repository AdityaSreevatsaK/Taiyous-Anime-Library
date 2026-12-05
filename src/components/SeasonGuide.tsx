import {episodeLabel,seasonCount,type SeasonGuide as Guide} from '../domain/seasonGuide';
export function SeasonGuidePanel({guide}:{guide:Guide}){
 const count=seasonCount(guide);
 return <section className="anime-info-panel season-guide-panel" aria-label="Series season guide">
   <div className="panel-overline">THE SERIES AT A GLANCE</div><h3>Seasons &amp; episodes</h3>
   <div className="series-guide-summary">{count!==undefined&&<span>{count} {count===1?'season':'seasons'}</span>}{guide.total!==undefined&&<span>{episodeLabel(guide.total)}{guide.source==='reviewed'?' in the original series':guide.source==='provider'?' listed':guide.source==='reference'?' in the linked reference':''}</span>}</div>
   {guide.seasons.length>0&&<div className="season-guide-rows">{guide.seasons.map(s=><div className="season-guide-row" key={s.number}><div className="season-guide-number" aria-hidden="true">{String(s.number).padStart(2,'0')}</div><div><strong>{s.title}</strong>{s.year&&<small>{s.year}</small>}{s.note&&<small>{s.note}</small>}</div><span className="season-guide-count">{episodeLabel(s.episodes)}</span></div>)}</div>}
   {guide.note&&<p className="season-guide-note">{guide.note}</p>}
   {guide.links&&<details className="guide-sources"><summary>Source information</summary>{guide.links.map(link=><a key={link.url} href={link.url} target="_blank" rel="noreferrer">{link.label}</a>)}</details>}
 </section>;
}
