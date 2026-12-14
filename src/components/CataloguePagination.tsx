import type { cataloguePage } from '../domain/cataloguePage';
type Props = ReturnType<typeof cataloguePage> & { onPage: (page:number)=>void };
export function CataloguePagination({page,pages,onPage}:Props) {
  if(pages<=1)return null;
  const numbers=[...new Set([1,page-1,page,page+1,pages].filter(n=>n>=1&&n<=pages))].sort((a,b)=>a-b);
  return <nav className="catalogue-pagination" aria-label="Catalogue pages">
    <button type="button" disabled={page===1} onClick={()=>onPage(page-1)} aria-label="Previous page">‹</button>
    {numbers.map((n,i)=><span key={n} className="pagination-item">{i>0&&n-numbers[i-1]!>1&&<span aria-hidden="true">…</span>}<button type="button" aria-label={'Page '+n} aria-current={n===page?'page':undefined} onClick={()=>onPage(n)}>{n}</button></span>)}
    <button type="button" disabled={page===pages} onClick={()=>onPage(page+1)} aria-label="Next page">›</button>
  </nav>;
}
