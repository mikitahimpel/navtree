# navtree

**A declarative, type-safe navigation tree for mobile web and native apps.**

Native apps navigate with a *tree of stacks*: tabs, a stack per tab, overlays such as
sheets on top. The browser only has one linear history and a URL. This repo describes
the whole navigation tree once, in a framework-free schema, and derives everything
else from it:

- typed navigation APIs (`open('review', { id, rating })`)
- URL serialization for the web, with a sheet stack in the query string
- deep link resolution with synthesized back stacks
- guards (auth, availability, region) that cut the stack at the first failure
- backward compatibility for old URL schemas
- a stable public link API for push notifications, email and sharing
- generated Swift and Kotlin types, plus universal link / app link files
- conformance fixtures that every platform runs, so a link resolves the same everywhere

```mermaid
flowchart LR
  S[nav schema<br/>modules · screens · sheets<br/>guards · links · legacy] --> W[Web<br/>types + resolver + routes]
  S --> I[iOS<br/>Sheet.swift + NavGuards]
  S --> A[Android<br/>Sheet.kt + NavGuards]
  S --> D[apple-app-site-association<br/>assetlinks.json]
  S --> F[nav.fixtures.json]
  F -.CI.-> W & I & A
```

## Quick look

```ts
// A module with its own screens and sheets, using shared ones
export const podcastsNav = defineModule({
  id: 'podcasts',
  uses: sharedNav,
  config: { defaultSort: 'recent' },
  requires: ['region.podcasts'],
  tabs: ['home', 'search', 'saved'],
  screens: {
    home: { path: 'home' },
    show: { path: 'show/:showId', args: { showId: showId() }, parent: 'home' },
  },
  sheets: {
    show: { args: { showId: showId() } },
    episode: {
      args: { showId: showId(), n: p.int() },
      parent: (a) => ({ kind: 'show', args: { showId: a.showId } }),
    },
  },
});
```

```ts
// Everything below is inferred and checked by the compiler
open('podcasts.episode', { showId, n: 12 });   // ✅
open('podcasts.episode', { showId });          // ❌ n missing
open('item', { id: 'dune' });                  // ❌ a plain string is not an ItemId
```

```ts
// One pipeline for every entry point
await resolveUrl(nav, '/l/episode/deep-space/12', { guards });
// → /podcasts/home?s=podcasts.show:deep-space,podcasts.episode:deep-space:12&v=3
```

## Read in order

1. [Mental model: a tree of stacks](docs/01-mental-model.md)
2. [Binding the tree to the browser](docs/02-web-binding.md)
3. [A declarative, modular schema](docs/03-schema.md)
4. [Type safety](docs/04-type-safety.md)
5. [Deep links, guards, data and backward compatibility](docs/05-deep-links.md)
6. [Angular + Ionic binding](docs/06-angular-ionic.md)
7. [Native apps, codegen and conformance](docs/07-native-and-codegen.md)

## Repository layout

```
src/core/              framework-free engine
  codec.ts             tiny param codecs (static type + runtime parser + metadata)
  define.ts            defineGuards / defineFeature / defineModule / defineNav + derived types
  url.ts               NavState ⇄ URL
  resolve.ts           the deep-link pipeline
example/
  nav/                 example schema: a library app with `books` and `podcasts` modules
  fixtures/            conformance fixtures (URL → expected canonical URL)
  angular/             reference binding for Angular + Ionic (not compiled here)
  native/              SwiftUI and Compose sketches using the generated types
generated/             output of `npm run gen`
scripts/gen.ts         codegen
test/                  runtime tests + compile-time type tests
```

## Run it

```bash
npm install
npm run typecheck   # includes compile-time type tests (test/types.check.ts)
npm test            # codecs, URL round-trips, all conformance fixtures
npm run gen         # regenerate generated/*
```

Requires Node 22+. No runtime dependencies.

## Core principles

- **The tree lives in memory; the URL encodes the active branch.** Browser history is an
  input device, not storage.
- **URL = identity, cache = server data, stream = live data, component = UI state.**
  Pass ids, never data.
- **Wait only on what decides whether a screen can open;** warm the cache for everything
  else.
- **Bad input degrades, never throws.** Unknown or invalid entries drop themselves and
  everything above them.
- **Public links never change.** Internal URLs can evolve behind a link table and data-only
  legacy rules.
- **One source, many platforms.** Types are generated; behaviour is pinned by shared
  fixtures.
