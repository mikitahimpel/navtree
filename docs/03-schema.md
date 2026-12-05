# 3. A declarative, modular schema

The schema describes **what exists**: modules (scopes), tabs, screens, sheets, their
args, parents, guards, data needs, public links and legacy rules. Platforms implement
only **how** things are rendered.

Schema files import nothing from any UI framework. Codegen, backend link builders and
conformance tests import them directly.

## Building blocks

```ts
defineGuards({...})              // named checks + the args they need
defineFeature(guards, {...})     // shared screens + sheets, usable by any module
defineModule({...})              // a scope: tabs, screens, sheets, config, access rules
defineNav({...})                 // composition root: modules + public links + legacy rules
```

See `example/nav/` for the full example.

### Guards

```ts
export const guards = defineGuards({
  auth: {},
  'item.available': { id: itemId() },
  'region.podcasts': {},
});
```

A guard declares the args it needs. A sheet may only list guards whose args it can
provide (checked at compile time).

### Shared feature

```ts
export const sharedNav = defineFeature(guards, {
  screens: {
    saved: { path: 'saved' },
    search: { path: 'search' },
  },
  sheets: {
    item: { args: { id: itemId() }, requires: ['item.available'], data: ['item.detail'] },
    review: {
      args: { id: itemId(), rating: p.optional(p.int()) },
      parent: (a) => ({ kind: 'item', args: { id: a.id } }),   // synthesized under deep links
      requires: ['auth', 'item.available'],
    },
  },
});
```

### Module

```ts
export const podcastsNav = defineModule({
  id: 'podcasts',
  uses: sharedNav,
  config: { defaultSort: 'recent', mediaType: 'podcast' },
  requires: ['region.podcasts'],            // checked before the module code downloads
  tabs: ['home', 'search', 'saved'],        // own screens ∪ shared screens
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

Module sheets are **namespaced** automatically: `podcasts.episode`. Shared sheets
stay plain: `item`. A parent name is resolved where the sheet was declared: own
module first, then shared.

### Composition root

```ts
export const nav = defineNav({
  version: 3,
  shared: sharedNav,
  modules: { books: booksNav, podcasts: podcastsNav },
  links: {
    '/l/review/:id': ({ id }) => ({ scope: 'books', sheets: [{ kind: 'review', args: { id } }] }),
    '/l/episode/:showId/:n': ({ showId, n }) => ({
      scope: 'podcasts',
      sheets: [{ kind: 'podcasts.episode', args: { showId, n } }],
    }),
  },
  legacy: [
    { kind: 'path', pattern: '/items/:id', to: ({ id }) => `/l/item/${id}` },
    { kind: 'renameSheet', upTo: 2, from: 'entry', to: 'item' },
  ],
});
```

## Shared pages with per-module behaviour

A shared page (e.g. search) is written once. Each module's route subtree provides a
`SCOPE` value (config) and strategy tokens (behaviour). The page injects them and
never branches on the module id:

```ts
export class SearchPage {
  private scope = inject(SCOPE);              // { defaultSort: 'recent', ... }
  private catalog = inject(CATALOG_SEARCH);   // module-specific implementation
  sort = input<Sort>();                       // optional URL override
  activeSort = computed(() => this.sort() ?? this.scope.defaultSort);
}
```

Use **config** for small differences and **strategy tokens** when the logic differs.
`if (scope.id === 'x')` in shared code is where modularity starts to rot.

## Module boundaries

```
src/core/        framework-free engine
example/nav/     schema (no UI imports)
shared/          shared pages and sheets; depend only on tokens
modules/books/   books-only pages, sheets, providers
modules/podcasts/
app/             composition
```

Enforce with lint (`eslint-plugin-boundaries` or Nx module boundaries):

- shared code cannot import modules
- modules cannot import each other
- the core imports nothing from features

The typed scoped API adds a second layer: code inside `books` can open shared sheets
and `books.*` sheets, never `podcasts.*` (`ScopedSheetKind<AppNav, 'books'>`).

## Adding a module

1. `x.nav.ts` (schema) and `x.components.ts` (lazy loaders)
2. register it in `defineNav({ modules })`
3. one route entry (generated from the schema)
4. one key in the sheet component map

The compiler flags anything you forget.

## Keep the schema boring

If you need conditionals or loops in the schema, that logic belongs in a named guard.
