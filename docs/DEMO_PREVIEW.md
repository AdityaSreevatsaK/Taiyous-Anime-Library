# Development preview and private production entry

Production: https://taiyous-anime-library.pages.dev/. The public demo was retired at the owner's request. The only production experience is the owner-authenticated journal. Old `/?private=1` links remain compatible; `?demo=1` and `?local=1` cannot activate a production demo or local journal.

For development, run `npm ci` and `npm run dev`, then open `/?demo=1` on localhost for fictional reset-on-refresh data or `/?local=1` for an isolated IndexedDB journal. Neither requires a private account. CI also uses intercepted fictional private API responses for production-build browser evidence.

The Cloudflare Pages Git integration builds master using `npm run build` and output `dist`. GitHub Actions independently verifies the exact locally built PR assets and responsive evidence, then exact master production assets, signed-out API boundary and private-only entry after merge. Never commit private records or credentials. Roll back with a reviewed revert or the Cloudflare deployment controls if required.
