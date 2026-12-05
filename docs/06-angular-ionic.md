# 6. Angular + Ionic binding

Reference files: `example/angular/`. They are not compiled by this repo.

## Two layers

1. **Page stack per tab.** Plain Ionic: `ion-tabs` + `ion-router-outlet`, URL path.
2. **One sheet stack** on top of the current page, in the `s` query param, rendered as
   `ion-modal`s.

If your sheets cover the tab bar, the user cannot switch tabs while sheets are open,
so a single global sheet stack is enough. If the tab bar stays visible above sheets,
switch to one sheet stack per tab and render sheets inside each tab instead of as
global overlays.

## `SheetNav`: the URL is the source of truth

```ts
readonly stack = computed(() => parseSheets(nav, rawQueryParam(search, 's')));

open<K extends SheetKind>(kind: K, args: SheetArgs<K>) { this.go([...this.stack(), { kind, args }], false); }

close() {
  if (history.state?.sheetPush) history.back();      // we pushed it: a real parent entry exists
  else this.go(this.stack().slice(0, -1), true);     // cold deep link: replace
}
```

## `SheetHost`: make the modals match the stack

```
keep the common prefix (compared by sheetKey)
dismiss extra modals, top first          (role 'sync')
load missing chunks in parallel
present missing modals in order
user swipes/taps close → remove from list → SheetNav.close() → URL catches up
```

All operations go through one promise queue so fast taps and Back presses cannot
interleave.

| Trigger | Flow |
|---|---|
| `open()` | URL push → stack changes → modal presented |
| browser/Android Back | popstate → stack shrinks → top modal dismissed |
| swipe-down / close button | modal closes → `close()` → `history.back()` → URL agrees |

## `SheetFrame`: modals and DI

`ModalController` creates modals with the **root** injector, so a modal cannot see
route-level providers such as `SCOPE`. Every sheet is presented through a small frame
component that builds the scoped injector and renders the real sheet with
`ngComponentOutlet`. It is also the natural place for sheet chrome, a skeleton and an
error boundary.

## Lazy loading and code splitting

- The sheet registry holds only arrow functions (`() => import(...)`); each sheet is
  its own chunk.
- A shared cache (`loadSheet`) lets prefetch and open share one request.
- Prefetch on intent (`pointerdown`), chained (the item sheet prefetches review), and
  on idle for the main flow (skip on `saveData`).
- Inside a sheet, split heavy parts further with `@defer` so the slide-in animation is
  not blocked.
- Watch out for barrel files re-exporting sheets into the main bundle, and handle
  chunk-load failures after a deploy (reload once or show "new version available").

## Modules as routes

Each module becomes a lazy route subtree:

```ts
{
  path: 'podcasts',
  canMatch: [/* module guards */],                     // before the chunk downloads
  providers: [{ provide: SCOPE, useValue: config }, ...strategies],
  loadChildren: () => buildModuleRoutes(podcastsNav),
}
```

Shared pages are mounted inside every module that lists them, and receive that
module's `SCOPE`. `/l/**` and legacy paths resolve through `resolveUrl` and redirect to
the canonical URL.
