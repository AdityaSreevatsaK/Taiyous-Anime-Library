import { HeaderMenu, UiIcon } from './HeaderMenu';
import { themes, type LibraryTheme } from '../domain/theme';

export function ThemeSelector({value,onChange}:{value:LibraryTheme;onChange:(theme:LibraryTheme)=>void}) {
  const name=themes.find(theme=>theme.id===value)?.name ?? 'Charcoal';
  return <HeaderMenu className="theme-menu" label={'Choose colour theme, currently '+name}
    trigger={<><span className={'theme-swatch theme-swatch-'+value} aria-hidden="true"/><span className="theme-current">{name}</span><UiIcon name="chevron"/></>}>
    {close=><><h2>Colour theme</h2><div className="theme-options">{themes.map(theme=>
      <button key={theme.id} type="button" aria-pressed={value===theme.id} aria-label={'Use '+theme.name+' theme'}
        onClick={event=>{const trigger=event.currentTarget.closest('.header-menu')?.querySelector<HTMLButtonElement>('.header-menu-trigger');onChange(theme.id);close();trigger?.focus();}}>
        <span className={'theme-swatch theme-swatch-'+theme.id} aria-hidden="true"/>{theme.name}
      </button>)}</div></>}
  </HeaderMenu>;
}
