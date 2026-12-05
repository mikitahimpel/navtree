import { defineModule, p } from '../../src/core/index.ts';
import { itemId } from './params.ts';
import { sharedNav } from './shared.nav.ts';

export const booksNav = defineModule({
  id: 'books',
  uses: sharedNav,
  config: { defaultSort: 'popular', mediaType: 'book' },
  tabs: ['home', 'search', 'saved', 'profile'],
  screens: {
    home: { path: 'home' },
    author: { path: 'author/:authorId', args: { authorId: p.string(/^[a-z0-9-]+$/, 'AuthorId') }, parent: 'home' },
  },
  sheets: {
    chapter: {
      args: { id: itemId(), chapter: p.int() },
      parent: (a) => ({ kind: 'item', args: { id: a.id } }), // shared sheet as parent
      requires: ['auth', 'item.available'],
    },
  },
});
