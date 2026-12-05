# 4. Type safety

The TypeScript schema is the type source. Everything is inferred from it; the web
needs no codegen. Native platforms get generated types from the same schema.

## Params are codecs

```ts
export const itemId = () => p.string(/^[a-z0-9-]{1,64}$/, 'ItemId');   // branded
p.int()
p.enum(['popular', 'recent', 'title'])
p.optional(p.int())
```

One definition gives:

- a **static type** (`Brand<string, 'ItemId'>`, `number`, a union, `T | null`)
- a **runtime parser** for untrusted input (URLs, push payloads, legacy links)
- **plain metadata** (`type`, `pattern`, `values`, `optional`, `brand`) for codegen

### Do you need a validation library?

No. URL params are flat, small values; `src/core/codec.ts` is about 100 lines and has
no dependencies. Reach for a library only when you already ship one, or when you also
validate API responses (objects, arrays, unions). If you want to keep that door open,
align the `Codec` interface with [Standard Schema](https://standardschema.dev).

## What the compiler checks

All of these are covered by `test/types.check.ts` (`@ts-expect-error` lines fail the
build if they stop being errors):

```ts
open('review', { id, rating: null });   // ✅
open('review', { id });                 // ❌ rating missing
open('item', { id: 'dune' });           // ❌ a plain string is not an ItemId
open('items', { id });                  // ❌ unknown sheet
```

- sheet kinds are inferred and namespaced: `'item' | 'review' | 'books.chapter' | ...`
- args are typed per sheet
- `parent` must return an existing sheet with valid args
- a sheet may only `require` guards whose args it provides
- `tabs` may only list existing screens (own or shared)
- guard implementations must be complete and typed (`GuardImpls<typeof guards>`)
- every sheet needs a component whose inputs match its args (see `example/angular/components.ts`)
- `switch (sheet.kind)` with `sheet satisfies never` breaks when a sheet is added
- link handlers get typed path params: `'/l/episode/:showId/:n'` → `{ showId, n }`

## The inference trick worth knowing

Sheets are inferred as `name → args shape` through a **reverse-mapped type**:

```ts
type SheetsInput<G, S extends Record<string, Shape>> = {
  [K in keyof S]: {
    args: S[K];
    parent?: (args: InferShape<S[K]>) => SheetRefOf<S>;
    requires?: readonly CompatibleGuards<G, InferShape<S[K]>>[];
  };
};
```

This lets the `parent` lambda get typed args without annotations. Inferring the whole
sheet object (`S & SheetsInput<S>`) instead makes TypeScript give up and fall back to
the constraint. `NoInfer<...>` is used where a position should only check, not infer.

## Keep compile times sane

Deep generic schemas can get slow and produce unreadable errors. Keep the schema
flat, avoid recursive conditional types beyond what is here, and keep the type tests:
they turn the type guarantees into regression tests.

## Native types

`npm run gen` writes `generated/Sheet.swift` and `generated/Sheet.kt`:

```swift
public enum Sheet: Hashable, Sendable {
    case item(id: ItemId)
    case review(id: ItemId, rating: Int?)
    case books(BooksSheet)
    case podcasts(PodcastsSheet)
}
public protocol NavGuards {
    func itemAvailable(id: ItemId) async -> GuardResult
}
```

```kotlin
sealed interface Sheet {
    data class Item(val id: ItemId) : Sheet
    sealed interface Podcasts : Sheet {
        data class Episode(val showId: ShowId, val n: Int) : Podcasts
    }
}
```

Types cannot be shared across languages, so **runtime agreement** (same regexes, same
enum values, same handling of invalid input) is enforced by the shared fixtures.
