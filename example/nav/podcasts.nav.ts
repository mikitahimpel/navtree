import { defineModule, p } from '../../src/core/index.ts';
import { showId } from './params.ts';
import { sharedNav } from './shared.nav.ts';

export const podcastsNav = defineModule({
  id: 'podcasts',
  uses: sharedNav,
  config: { defaultSort: 'recent', mediaType: 'podcast' },
  requires: ['region.podcasts'], // checked before the module chunk is downloaded
  tabs: ['home', 'search', 'saved'],
  screens: {
    home: { path: 'home' },
    show: { path: 'show/:showId', args: { showId: showId() }, parent: 'home' },
  },
  sheets: {
    show: { args: { showId: showId() } },
    episode: {
      args: { showId: showId(), n: p.int() },
      parent: (a) => ({ kind: 'show', args: { showId: a.showId } }), // own module sheet as parent
    },
  },
});
