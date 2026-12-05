/**
 * Tiny codecs for navigation params.
 *
 * A codec gives you two things from one definition:
 *  - a static type (via `Infer<C>`), used by the compiler everywhere
 *  - a runtime parser, used on untrusted input (URLs, push payloads, legacy links)
 *
 * `meta` is plain data so other platforms (Swift, Kotlin) can be generated from it.
 * No validation library is needed for URL params; they are small, flat values.
 */

export interface CodecMeta {
  readonly type: 'string' | 'enum' | 'int';
  readonly pattern?: string;
  readonly values?: readonly string[];
  readonly optional?: boolean;
  readonly brand?: string;
}

export interface Codec<T> {
  /** Returns `undefined` when the raw value is invalid. */
  parse(raw: string | undefined): T | undefined;
  serialize(value: T): string;
  readonly meta: CodecMeta;
}

export type Infer<C> = C extends Codec<infer T> ? T : never;

declare const brandSymbol: unique symbol;
/** Nominal type: a `Brand<string, 'ItemId'>` can only come from a codec, not from any string. */
export type Brand<T, B extends string> = T & { readonly [brandSymbol]: B };

function string(): Codec<string>;
function string<B extends string>(pattern: RegExp, brand: B): Codec<Brand<string, B>>;
function string(pattern?: RegExp, brand?: string): Codec<string> {
  return {
    parse: (raw) => (raw !== undefined && raw !== '' && (!pattern || pattern.test(raw)) ? raw : undefined),
    serialize: (value) => value,
    meta: { type: 'string', ...(pattern ? { pattern: pattern.source } : {}), ...(brand ? { brand } : {}) },
  };
}

function enumOf<const T extends readonly [string, ...string[]]>(values: T): Codec<T[number]> {
  return {
    parse: (raw) => ((values as readonly string[]).includes(raw ?? '') ? (raw as T[number]) : undefined),
    serialize: (value) => value,
    meta: { type: 'enum', values },
  };
}

function int(): Codec<number> {
  return {
    parse: (raw) => {
      if (raw === undefined || !/^-?\d+$/.test(raw)) return undefined;
      const n = Number(raw);
      return Number.isSafeInteger(n) ? n : undefined;
    },
    serialize: (value) => String(value),
    meta: { type: 'int' },
  };
}

function optional<T>(codec: Codec<T>): Codec<T | null> {
  return {
    parse: (raw) => (raw === undefined || raw === '' ? null : codec.parse(raw)),
    serialize: (value) => (value === null ? '' : codec.serialize(value)),
    meta: { ...codec.meta, optional: true },
  };
}

export const p = { string, enum: enumOf, int, optional };

// ---------------------------------------------------------------------------
// Shapes: ordered records of codecs (order = positional order in URLs)
// ---------------------------------------------------------------------------

export type Shape = { readonly [key: string]: Codec<any> };
export type InferShape<S extends Shape> = { -readonly [K in keyof S]: Infer<S[K]> };

/** Positional parse (`kind:a:b` in the sheet query param). `null` if any value is invalid. */
export function parseShape<S extends Shape>(shape: S, raw: readonly (string | undefined)[]): InferShape<S> | null {
  const out: Record<string, unknown> = {};
  const keys = Object.keys(shape);
  if (raw.length > keys.length) return null;
  for (const [i, key] of keys.entries()) {
    const value = shape[key]!.parse(raw[i]);
    if (value === undefined) return null;
    out[key] = value;
  }
  return out as InferShape<S>;
}

/** Named parse (path params, link params). */
export function parseNamed<S extends Shape>(shape: S, raw: Readonly<Record<string, string | undefined>>): InferShape<S> | null {
  return parseShape(shape, Object.keys(shape).map((k) => raw[k]));
}

/** Positional serialize; trailing empty optionals are trimmed. */
export function serializeShape(shape: Shape, value: Readonly<Record<string, unknown>>): string[] {
  const parts = Object.keys(shape).map((k) => shape[k]!.serialize(value[k] as never));
  while (parts.length > 0 && parts[parts.length - 1] === '') parts.pop();
  return parts;
}
