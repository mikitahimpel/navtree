import { defineGuards } from '../../src/core/index.ts';
import { itemId } from './params.ts';

/** Named checks. Each platform implements them; the schema only says what args they need. */
export const guards = defineGuards({
  auth: {},
  'item.available': { id: itemId() },
  'region.podcasts': {},
});
