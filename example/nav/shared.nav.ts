import { defineFeature, p } from '../../src/core/index.ts';
import { guards } from './guards.nav.ts';
import { itemId, sort } from './params.ts';

/** Screens and sheets every module can use. Each module provides its own config to them. */
export const sharedNav = defineFeature(guards, {
  screens: {
    saved: { path: 'saved' },
    search: { path: 'search' },
    profile: { path: 'profile', requires: ['auth'] },
  },
  sheets: {
    item: {
      args: { id: itemId() },
      requires: ['item.available'],
      data: ['item.detail'],
    },
    review: {
      args: { id: itemId(), rating: p.optional(p.int()) },
      parent: (a) => ({ kind: 'item', args: { id: a.id } }),
      requires: ['auth', 'item.available'],
      data: ['item.detail', 'user.reviews'],
    },
    filters: {
      args: { sort: p.optional(sort()) },
    },
  },
});
