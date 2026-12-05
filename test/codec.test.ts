import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { p, parseShape, serializeShape } from '../src/core/index.ts';

test('string with pattern', () => {
  const c = p.string(/^[a-z]+$/, 'Slug');
  assert.equal(c.parse('abc'), 'abc');
  assert.equal(c.parse('ABC'), undefined);
  assert.equal(c.parse(''), undefined);
  assert.equal(c.parse(undefined), undefined);
});

test('enum', () => {
  const c = p.enum(['a', 'b']);
  assert.equal(c.parse('a'), 'a');
  assert.equal(c.parse('c'), undefined);
});

test('int', () => {
  const c = p.int();
  assert.equal(c.parse('42'), 42);
  assert.equal(c.parse('-3'), -3);
  assert.equal(c.parse('4.2'), undefined);
  assert.equal(c.parse('9007199254740993'), undefined);
});

test('optional', () => {
  const c = p.optional(p.int());
  assert.equal(c.parse(undefined), null);
  assert.equal(c.parse(''), null);
  assert.equal(c.parse('x'), undefined, 'present but invalid is still invalid');
  assert.equal(c.serialize(null), '');
});

test('shape: positional parse and trimmed serialize', () => {
  const shape = { id: p.string(), n: p.optional(p.int()) };
  assert.deepEqual(parseShape(shape, ['a']), { id: 'a', n: null });
  assert.deepEqual(parseShape(shape, ['a', '2']), { id: 'a', n: 2 });
  assert.equal(parseShape(shape, ['a', 'x']), null);
  assert.equal(parseShape(shape, ['a', '1', 'extra']), null);
  assert.deepEqual(serializeShape(shape, { id: 'a', n: null }), ['a']);
});
