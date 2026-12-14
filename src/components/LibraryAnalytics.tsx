import type { libraryStats } from '../domain/journalTools';
export function LibraryAnalytics({total,metrics}:{total:number;metrics:ReturnType<typeof libraryStats>}) {
  const items:[string,string|number][]=[
    ['Total anime',total],['Watching',metrics.watching],['Completed',metrics.completed],
    ['Plan to watch',metrics.planned],['On hold',metrics.paused],['Dropped',metrics.dropped],
    ['Favourites',metrics.favourites],['Rated anime',metrics.rated],
    ['Average personal rating',metrics.averageRating===null?'Unrated':metrics.averageRating.toFixed(1)+'/10'],
    ['Episodes marked watched',metrics.watchedTotal],
    ['Recorded viewing time',metrics.knownMinutes?Math.floor(metrics.knownMinutes/60)+'h '+metrics.knownMinutes%60+'m':'Not recorded'],
    ['Watched episodes without runtime',metrics.unknownRuntime]
  ];
  return <section className="management-page" aria-labelledby="management-heading">
    <h2 id="management-heading" tabIndex={-1}>Viewing statistics</h2>
    <dl className="analytics-grid">{items.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <p className="management-note">Episode totals and runtime reflect explicitly recorded watch history, not inferred completion.</p>
  </section>;
}
