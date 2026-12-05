import { InjectionToken, inject } from '@angular/core';
import { QueryClient } from '@tanstack/angular-query-experimental';
import type { GuardImpls } from '../../src/core';
import type { guards } from '../nav/guards.nav';
import { AuthStore, Region } from './stores';
import { ItemQueries } from './queries';

/**
 * Guard implementations. The `satisfies`-style typing comes from GuardImpls:
 * a guard added to the schema is a compile error here until it is implemented.
 *
 * Guards do not "pass data" to sheets. They fill the shared query cache with
 * ensureQueryData; the sheet reads the same cache entry and renders without a
 * loading flash.
 */
export const GUARDS = new InjectionToken<GuardImpls<typeof guards>>('GUARDS', {
  providedIn: 'root',
  factory: () => {
    const auth = inject(AuthStore);
    const region = inject(Region);
    const qc = inject(QueryClient);
    const items = inject(ItemQueries);

    return {
      auth: async () => {
        await auth.ready();
        return auth.loggedIn() || { login: true };
      },
      'item.available': async ({ id }) => {
        try {
          const item = await qc.ensureQueryData(items.detail(id));
          return item.available || 'drop';
        } catch (e) {
          // 404 → drop. Network error → let the sheet open and show its own error state.
          return (e as { status?: number }).status === 404 ? 'drop' : true;
        }
      },
      'region.podcasts': () => region.allows('podcasts') || 'drop',
    };
  },
});
