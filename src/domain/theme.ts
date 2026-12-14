export const themes = [
  {id:'charcoal',name:'Charcoal'},
  {id:'plum',name:'Plum'},
  {id:'sage',name:'Sage'},
  {id:'sepia',name:'Sepia'},
] as const;
export type LibraryTheme = typeof themes[number]['id'];
const KEY = 'taiyou-anime-theme';
export function validTheme(value: unknown): LibraryTheme {
  return themes.find(theme => theme.id === value)?.id ?? 'charcoal';
}
export function initialTheme(): LibraryTheme {
  try { return validTheme(window.localStorage.getItem(KEY)); } catch { return 'charcoal'; }
}
export function applyTheme(theme: LibraryTheme, persist = true) {
  document.documentElement.dataset.theme = theme;
  if(!persist)return;
  try { window.localStorage.setItem(KEY, theme); } catch { /* theme remains available for this tab */ }
}
