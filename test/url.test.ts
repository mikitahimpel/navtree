import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { parseInternal, rawQueryParam, serializeState, withParents, type NavState } from '../src/core/index.ts';
import { nav } from '../example/nav/nav.ts';

const roundTrip = (state: NavState) => {
  const url = serializeState(nav, state);
  const u = new URL(url, 'https://x.invalid');
  return parseInternal(nav, u.pathname, rawQueryParam(u.search, 's'));
};

test('state round-trips through the URL', () => {
  const state: NavState = {
    scope: 'podcasts',
    screen: 'show',
    params: { showId: 'deep-space' },
    sheets: [
      { kind: 'podcasts.show', args: { showId: 'deep-space' } },
      { kind: 'podcasts.episode', args: { showId: 'deep-space', n: 12 } },
    ],
  };
  assert.equal(serializeState(nav, state), '/podcasts/show/deep-space?s=podcasts.show:deep-space,podcasts.episode:deep-space:12&v=3');
  assert.deepEqual(roundTrip(state), state);
});

test('withParents does not duplicate an existing parent', () => {
  const sheets = withParents(nav, [
    { kind: 'item', args: { id: 'dune' } },
    { kind: 'review', args: { id: 'dune', rating: null } },
  ]);
  assert.deepEqual(sheets.map((s) => s.kind), ['item', 'review']);
});

test('withParents resolves module-local parent names', () => {
  const sheets = withParents(nav, [{ kind: 'podcasts.episode', args: { showId: 'x', n: 1 } }]);
  assert.deepEqual(sheets.map((s) => s.kind), ['podcasts.show', 'podcasts.episode']);
});
