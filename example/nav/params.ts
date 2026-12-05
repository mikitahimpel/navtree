import { p } from '../../src/core/index.ts';

export const itemId = () => p.string(/^[a-z0-9-]{1,64}$/, 'ItemId');
export const showId = () => p.string(/^[a-z0-9-]{1,64}$/, 'ShowId');
export const sort = () => p.enum(['popular', 'recent', 'title']);
