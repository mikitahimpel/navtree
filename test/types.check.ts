/**
 * Compile-time tests. `npm run typecheck` fails if any `@ts-expect-error` line
 * stops being an error, so these guarantee the types stay strict.
 */
import { defineFeature, defineModule, p, type GuardImpls, type InferShape } from '../src/core/index.ts';
import { guards } from '../example/nav/guards.nav.ts';
import { itemId } from '../example/nav/params.ts';
import { sharedNav } from '../example/nav/shared.nav.ts';
import type { BooksSheetKind, GuardName, Sheet, SheetArgs, SheetKind } from '../example/nav/nav.ts';

type Expect<T extends true> = T;
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

// --- Sheet kinds are inferred and namespaced --------------------------------
export type _kinds = Expect<
  Equal<SheetKind, 'item' | 'review' | 'filters' | 'books.chapter' | 'podcasts.show' | 'podcasts.episode'>
>;
export type _scoped = Expect<Equal<BooksSheetKind, 'item' | 'review' | 'filters' | 'books.chapter'>>;
export type _guards = Expect<Equal<GuardName, 'auth' | 'item.available' | 'region.podcasts'>>;

// --- Args are typed per sheet -------------------------------------------------
export type _episodeArgs = Expect<Equal<SheetArgs<'podcasts.episode'>['n'], number>>;
export type _reviewRating = Expect<Equal<SheetArgs<'review'>['rating'], number | null>>;
export type _sortArg = Expect<Equal<SheetArgs<'filters'>['sort'], 'popular' | 'recent' | 'title' | null>>;

// --- A typed open() --------------------------------------------------------------
declare function open<K extends SheetKind>(kind: K, args: SheetArgs<K>): void;
declare const id: SheetArgs<'item'>['id'];

open('item', { id });
open('review', { id, rating: null });
// @ts-expect-error: rating missing
open('review', { id });
// @ts-expect-error: a plain string is not an ItemId (it must come from a codec)
open('item', { id: 'dune' });
// @ts-expect-error: unknown sheet
open('items', { id });

// --- Exhaustive handling --------------------------------------------------------
export function title(sheet: Sheet): string {
  switch (sheet.kind) {
    case 'item':
      return `Item ${sheet.args.id}`;
    case 'review':
      return `Review ${sheet.args.id}`;
    case 'filters':
      return 'Filters';
    case 'books.chapter':
      return `Chapter ${sheet.args.chapter}`;
    case 'podcasts.show':
      return `Show ${sheet.args.showId}`;
    case 'podcasts.episode':
      return `Episode ${sheet.args.n}`;
    default:
      return sheet satisfies never;
  }
}

// --- Guard implementations must be complete and correctly typed -------------------
export const impls = {
  auth: () => true,
  'item.available': ({ id }) => id.length > 0 || 'drop',
  'region.podcasts': () => true,
} satisfies GuardImpls<typeof guards>;

// @ts-expect-error: 'region.podcasts' not implemented
export const incomplete: GuardImpls<typeof guards> = { auth: () => true, 'item.available': () => true };

// --- Schema mistakes are compile errors ---------------------------------------
defineFeature(guards, {
  screens: {},
  sheets: {
    // @ts-expect-error: 'item.available' needs `id`, which `filters2` does not have
    filters2: { args: { sort: p.optional(p.string()) }, requires: ['item.available'] },
  },
});

defineFeature(guards, {
  screens: {},
  sheets: {
    a: { args: { id: itemId() } },
    // @ts-expect-error: parent must reference an existing sheet
    b: { args: { id: itemId() }, parent: (x) => ({ kind: 'nope', args: { id: x.id } }) },
  },
});

defineModule({
  id: 'x',
  uses: sharedNav,
  config: {},
  // @ts-expect-error: 'settings' is neither a module screen nor a shared screen
  tabs: ['home', 'settings'],
  screens: { home: { path: 'home' } },
  sheets: {},
});

// Codec inference
export type _shape = Expect<Equal<InferShape<{ n: ReturnType<typeof p.int> }>, { n: number }>>;
