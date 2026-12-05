import type { InputSignal, Type } from '@angular/core';
import type { AppNav, SheetArgs, SheetKind } from '../nav/nav';

/** A component whose inputs exactly match a sheet's args. */
type SheetComponent<A> = { [P in keyof A]-?: InputSignal<A[P]> };
type Loader<A> = () => Promise<Type<SheetComponent<A>>>;

/**
 * Every sheet in the app → lazy loader. Adding a sheet to the schema without a
 * component, or with mismatched inputs, is a compile error. Only these arrow
 * functions are in the main bundle; the sheet code stays in its own chunk.
 */
export const SHEET_COMPONENTS = {
  item: () => import('./sheets/item.sheet').then((m) => m.ItemSheet),
  review: () => import('./sheets/review.sheet').then((m) => m.ReviewSheet),
  filters: () => import('./sheets/filters.sheet').then((m) => m.FiltersSheet),
  'books.chapter': () => import('./sheets/chapter.sheet').then((m) => m.ChapterSheet),
  'podcasts.show': () => import('./sheets/show.sheet').then((m) => m.ShowSheet),
  'podcasts.episode': () => import('./sheets/episode.sheet').then((m) => m.EpisodeSheet),
} satisfies { [K in SheetKind]: Loader<SheetArgs<K>> };

/** Screens per module (own + shared), also lazy. */
export const SCREEN_COMPONENTS = {
  books: {
    home: () => import('./books/home.page').then((m) => m.BooksHomePage),
    author: () => import('./books/author.page').then((m) => m.AuthorPage),
  },
  podcasts: {
    home: () => import('./podcasts/home.page').then((m) => m.PodcastsHomePage),
    show: () => import('./podcasts/show.page').then((m) => m.ShowPage),
  },
  shared: {
    saved: () => import('./shared/saved.page').then((m) => m.SavedPage),
    search: () => import('./search.page').then((m) => m.SearchPage),
    profile: () => import('./shared/profile.page').then((m) => m.ProfilePage),
  },
} satisfies {
  [M in keyof AppNav['modules']]: { [S in keyof AppNav['modules'][M]['screens']]: () => Promise<Type<unknown>> };
} & { shared: { [S in keyof AppNav['shared']['screens']]: () => Promise<Type<unknown>> } };

// Shared cache so a prefetch on pointerdown and the real open share one request.
const cache = new Map<string, Promise<Type<unknown>>>();
export function loadSheet(kind: SheetKind): Promise<Type<unknown>> {
  let pending = cache.get(kind);
  if (!pending) {
    pending = (SHEET_COMPONENTS[kind] as () => Promise<Type<unknown>>)();
    pending.catch(() => cache.delete(kind)); // allow retry after a failed chunk load
    cache.set(kind, pending);
  }
  return pending;
}
export const prefetchSheet = (kind: SheetKind) => void loadSheet(kind).catch(() => undefined);
