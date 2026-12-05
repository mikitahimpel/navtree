import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { resolveUrl, type GuardImpls } from '../src/core/index.ts';
import { guards } from '../example/nav/guards.nav.ts';
import { nav } from '../example/nav/nav.ts';

interface Fixture {
  name: string;
  url: string;
  ctx?: { auth?: boolean; region?: boolean; unavailable?: string[] };
  expect: { url: string; pendingLogin?: string | null; legacy?: boolean };
}

const { cases } = JSON.parse(readFileSync(new URL('../example/fixtures/nav.fixtures.json', import.meta.url), 'utf8')) as {
  cases: Fixture[];
};

/** Mocked guard implementations driven by the fixture's `ctx`. */
const mockGuards = (ctx: Fixture['ctx'] = {}): GuardImpls<typeof guards> => ({
  auth: () => (ctx.auth ?? false) || { login: true },
  'item.available': ({ id }) => !(ctx.unavailable ?? []).includes(id) || 'drop',
  'region.podcasts': () => (ctx.region ?? true) || 'drop',
});

for (const fixture of cases) {
  test(fixture.name, async () => {
    const out = await resolveUrl(nav, fixture.url, { guards: mockGuards(fixture.ctx) });
    assert.equal(out.url, fixture.expect.url);
    assert.equal(out.pendingLogin, fixture.expect.pendingLogin ?? null);
    assert.equal(out.legacy, fixture.expect.legacy ?? false);
  });
}
