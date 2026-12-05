# 5. Deep links, guards, data and backward compatibility

## One pipeline for every entry point

Cold loads, `popstate` on history entries written by an older version, universal
links, push notifications and in-app navigation all go through the same steps
(`src/core/resolve.ts`):

```
raw URL
  → legacy rewrite      old path shapes → public links; old sheet names renamed
  → match               public link table, or internal URL parse
  → parse               codecs validate every arg; invalid → dropped, never thrown
  → synthesize parents  /l/review/dune → [item(dune), review(dune)]
  → guards              in parallel; cut the stack at the first failure
  → canonical state     + canonical URL (web: replaceState if it differs)
```

## Guards

Guards are named in the schema and implemented per platform. Results:

| Result | Effect |
|---|---|
| `true` | keep |
| `'drop'` | drop this entry and everything above it |
| `{ redirect: [...] }` | replace this entry (and above) with other sheets |
| `{ login: true }` | keep what is allowed below, remember the full link, show login, replay after |

- **Module access** (`requires` on a module) runs first. On the web, implement it as
  `canMatch` so the module's chunk is not even downloaded.
- **Sheet guards** run in parallel; the stack is cut at the first failure.
- When the resolved state differs from the URL, replace the URL: the address bar never
  shows a state the user is not in.

## Data loading

**Pass ids, never data.** The URL carries identity, a shared query cache carries data:

```
URL       = identity      (ids)
cache     = server data   guards, prefetch and components all read it
stream    = live data     websocket/SSE stores, merged in components
component = UI state      form input, chart range, scroll
```

- A guard that needs data calls `ensureQueryData(...)`. That **fills the cache**, so the
  sheet that opens next renders without a loading flash. This is how a guard "passes
  data" to the screen.
- Block only on what decides whether the screen can open (existence, permissions).
  Everything else loads after it is visible, behind skeletons.
- Download the component chunk and the data **in parallel**, and start both on
  `pointerdown`.
- 404 → drop with a short message. Network error → open anyway and let the screen show
  its own error state. Slow check → fail open to the safest parent.

Why not pass resolved data through component props? It is a stale snapshot,
invalidation cannot reach it, it is lost on reload, and it couples guards to component
shapes.

### Router resolvers

Framework resolvers (e.g. Angular `ResolveFn`) run per route and **block the
transition**. Use them for path-based pages as cache warmers: await only the critical
query, fire-and-forget the rest. They do not fit sheets: sheets live in a query param
and need per-sheet decisions.

## Backward compatibility

- **Version the schema** (`v=3`; no `v` means version 1).
- **Legacy rules are data:**
  ```ts
  legacy: [
    { kind: 'path', pattern: '/items/:id', to: ({ id }) => `/l/item/${id}` },  // old paths → public links
    { kind: 'renameSheet', upTo: 2, from: 'entry', to: 'item' },               // old sheet names
  ]
  ```
- **Run them on every URL**, including `popstate` (old history entries survive deploys).
- **Unknown kinds and invalid args are dropped, never thrown.** A bad link degrades to
  the nearest valid parent.
- **Track legacy hits** (`outcome.legacy`) and delete a rule only after months of
  near-zero usage. Emails, push notifications, bookmarks and search results keep old
  links alive for years.
- **Golden fixtures:** every URL shape ever shipped, with its expected canonical URL. Add
  rows, never remove them.

## A stable public link API

The biggest win: everything outside the app (push, email, backend, share buttons,
partners) produces only **public links**:

```
/l/item/:id
/l/review/:id
/l/episode/:showId/:n
```

They never change. The link table maps them to whatever the internal schema currently
is, so internal URLs can evolve freely. Ship a small `buildLink()` package generated
from the schema so nobody hand-crafts URLs.

## Universal links and app links

`npm run gen` derives the domain association files from the link table:

```json
// /.well-known/apple-app-site-association
{ "applinks": { "details": [{ "appIDs": ["TEAMID.com.example.app"], "components": [{ "/": "/l/*" }] }] } }
```

```xml
<intent-filter android:autoVerify="true">
  <data android:scheme="https" android:host="example.com" android:pathPrefix="/l/"/>
</intent-filter>
```

One link, three outcomes, the same resolved state:

| | iOS (installed) | Android (installed) | browser (no app) |
|---|---|---|---|
| receive | `onOpenURL` | intent data | page load |
| resolve | ported resolver | ported resolver | `resolveUrl` |
| render | `TabView` + sheet stack | bottom nav + sheets | URL + modals |

**The mobile web is the universal-link fallback.** Without the app installed, the OS
opens the browser and the web resolves the same state.

Gotchas:

- Universal links do not fire for navigations inside your own domain in Safari, or
  for typed URLs. The web must handle every link.
- Apple caches the association file through its CDN; changes take time. Keep the
  pattern broad (`/l/*`) and evolve inside the resolver.
- `assetlinks.json` needs both the upload key and the store signing key fingerprints.
  On recent Android versions, failed verification means links open in the browser.
- Serve `/l/*` from the SPA (index fallback), ideally redirecting at the edge so
  crawlers and link previews see canonical pages.
- Deferred deep links (link → install → open in place) need an attribution SDK; feed
  its URL into the same resolver.
