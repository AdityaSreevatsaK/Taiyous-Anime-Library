// Public navigation only. Never include private catalogue identifiers or credentials.
const HUB_URL='https://taiyous-shared-core.pages.dev/';
export function SiteFooter(){
  return <footer className="site-credit-footer">
    <a className="site-hub-link" href={HUB_URL} rel="noreferrer"><span aria-hidden="true">←</span> Back to Taiyou Hub</a>
    <span className="site-credit-text">© {new Date().getFullYear()} Taiyou's Anime Library <span aria-hidden="true">·</span> Created by Taiyou</span>
  </footer>;
}
