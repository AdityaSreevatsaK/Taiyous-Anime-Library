/** Pure local search; never uploads personal metadata or performs network I/O. */
export function searchCatalogue<T extends { title: string; aliases: string[]; genres?: string[]; synopsis?: string; releaseYear?: number }>(
  items: readonly T[], term: string,
): T[] {
  const query = term.normalize('NFKC').trim().toLocaleLowerCase();
  if (!query) return [...items];
  return items.filter(item => [item.title, ...item.aliases,...(item.genres??[]),item.synopsis??'',String(item.releaseYear??'')].some(value =>
    value.normalize('NFKC').toLocaleLowerCase().includes(query)));
}
