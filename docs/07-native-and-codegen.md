# 7. Native apps, codegen and conformance

## One state shape everywhere

```
NavState = { scope, screen, params, sheets[] }   (+ inactive tab stacks in memory)
```

| | Web | iOS (SwiftUI) | Android (Compose) |
|---|---|---|---|
| scope / tab | URL path | `TabView` selection | bottom nav, multiple back stacks |
| pages | router outlet stack | `NavigationStack(path:)` per tab | `NavHost` back stack per tab |
| sheets | `?s=` + modals | stacked `.sheet` | stacked bottom sheets |
| entry | URL | `onOpenURL` | intent data |

## Codegen

`npm run gen` (`scripts/gen.ts`) writes:

| File | Use |
|---|---|
| `generated/nav.json` | platform-neutral description; input for any other generator |
| `generated/Sheet.swift` | `Sheet` enum with nested module enums, branded ids, `NavGuards` protocol |
| `generated/Sheet.kt` | sealed `Sheet` hierarchy, value classes, `NavGuards` interface |
| `generated/apple-app-site-association` | iOS universal link paths |
| `generated/assetlinks.json` | Android app link verification |

The templates are deliberately plain strings. The point is a single source, not a
clever generator. Adding a guard to the schema breaks every platform's build until it
is implemented.

## Porting the resolver

The resolver (`src/core/resolve.ts`) is small: path matching, codec parsing, parent
synthesis, guards, legacy rules. Port it once per platform. Generated metadata means
you do not port the schema itself.

The heavier alternative is a shared runtime core (e.g. Kotlin Multiplatform compiled
to JS/Wasm for the web). It gives the strongest guarantees but adds build complexity
and bundle weight on mobile web. Schema + codegen + fixtures gets most of the benefit.

## Conformance fixtures

`example/fixtures/nav.fixtures.json`:

```json
{
  "name": "parent is synthesized below a deep-linked sheet",
  "url": "/l/review/dune",
  "ctx": { "auth": true },
  "expect": { "url": "/books/home?s=item:dune,review:dune&v=3" }
}
```

Every platform's CI runs every case against its own resolver with mocked guards
(`ctx`). A deep link resolves identically everywhere, or the build goes red. Rows are
only ever added.

## Ownership

Keep the schema in a shared package that web, iOS, Android and backend depend on.
Changes go through review by all platforms, which is also where URL compatibility is
checked.
