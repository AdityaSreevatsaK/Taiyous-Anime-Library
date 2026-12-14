export const CATALOGUE_PAGE_SIZE = 60;
export function cataloguePage(total: number, requested: number) {
  const pages = Math.max(1, Math.ceil(total / CATALOGUE_PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number.isSafeInteger(requested) ? requested : 1));
  const start = (page - 1) * CATALOGUE_PAGE_SIZE;
  return { page, pages, start, end: Math.min(total, start + CATALOGUE_PAGE_SIZE) };
}
export function readPage(value: string | null) {
  if (!value || !/^[1-9][0-9]{0,8}$/.test(value)) return 1;
  return Number(value);
}
