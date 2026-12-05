import { defineNav, type ArgsOf, type GuardNameOf, type ScopedSheetKind, type SheetKindOf, type SheetOf } from '../../src/core/index.ts';
import { booksNav } from './books.nav.ts';
import { podcastsNav } from './podcasts.nav.ts';
import { sharedNav } from './shared.nav.ts';

export const nav = defineNav({
  version: 3,
  shared: sharedNav,
  modules: { books: booksNav, podcasts: podcastsNav },

  /** Stable public link API. Push, email, backend and share buttons only ever produce these. */
  links: {
    '/l/item/:id': ({ id }) => ({ scope: 'books', sheets: [{ kind: 'item', args: { id } }] }),
    '/l/review/:id': ({ id }) => ({ scope: 'books', sheets: [{ kind: 'review', args: { id } }] }),
    '/l/chapter/:id/:chapter': ({ id, chapter }) => ({
      scope: 'books',
      sheets: [{ kind: 'books.chapter', args: { id, chapter } }],
    }),
    '/l/author/:authorId': ({ authorId }) => ({ scope: 'books', screen: 'author', params: { authorId } }),
    '/l/episode/:showId/:n': ({ showId, n }) => ({
      scope: 'podcasts',
      sheets: [{ kind: 'podcasts.episode', args: { showId, n } }],
    }),
  },

  /** Never delete a rule until analytics shows (near) zero legacy hits for months. */
  legacy: [
    // v1 used path-based item pages
    { kind: 'path', pattern: '/items/:id', to: ({ id }) => `/l/item/${id}` },
    { kind: 'path', pattern: '/items/:id/reviews', to: ({ id }) => `/l/review/${id}` },
    // v2 called the item sheet "entry"
    { kind: 'renameSheet', upTo: 2, from: 'entry', to: 'item' },
  ],
});

export type AppNav = typeof nav;
export type SheetKind = SheetKindOf<AppNav>;
export type Sheet = SheetOf<AppNav>;
export type SheetArgs<K extends SheetKind> = ArgsOf<AppNav, K>;
export type GuardName = GuardNameOf<AppNav>;
export type BooksSheetKind = ScopedSheetKind<AppNav, 'books'>;
export type PodcastsSheetKind = ScopedSheetKind<AppNav, 'podcasts'>;
