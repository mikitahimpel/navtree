/**
 * Web binding: NavState <-> URL.
 *
 *   /{scope}/{screen path}?s={sheet},{sheet}&v={schema version}
 *   /podcasts/show/deep-space?s=podcasts.episode:deep-space:12&v=3
 *
 * The URL path encodes the active page; the `s` query param encodes the sheet
 * stack on top of it. Only the active branch of the navigation tree is in the
 * URL; other tabs' stacks live in memory.
 */
import { parseNamed, parseShape, serializeShape, type Shape } from './codec.ts';
import type { Module, Nav, ScreenBase, SheetValue } from './define.ts';

export interface NavState {
  scope: string;
  screen: string;
  params: Record<string, unknown>;
  sheets: SheetValue[];
}

export const sheetKey = (nav: Nav, sheet: SheetValue): string => {
  const def = nav.sheetRegistry.get(sheet.kind);
  if (!def) throw new Error(`Unknown sheet "${sheet.kind}"`);
  return [sheet.kind, ...serializeShape(def.args, sheet.args).map(encodeURIComponent)].join(':');
};

export function screensOf(mod: Module): Record<string, ScreenBase> {
  return { ...(mod.uses.screens as Record<string, ScreenBase>), ...(mod.screens as Record<string, ScreenBase>) };
}

export function serializeState(nav: Nav, state: NavState): string {
  const mod = nav.modules[state.scope];
  if (!mod) throw new Error(`Unknown scope "${state.scope}"`);
  const screen = screensOf(mod)[state.screen];
  if (!screen) throw new Error(`Unknown screen "${state.screen}" in scope "${state.scope}"`);

  const path = screen.path.replace(/:([A-Za-z0-9_]+)/g, (_, key: string) => {
    const codec = screen.args?.[key];
    return encodeURIComponent(codec ? codec.serialize(state.params[key] as never) : String(state.params[key]));
  });

  // Built by hand: sheet args are already percent-encoded, and `:` / `,` stay readable.
  const parts: string[] = [];
  if (state.sheets.length > 0) parts.push(`s=${state.sheets.map((s) => sheetKey(nav, s)).join(',')}`);
  parts.push(`v=${nav.version}`);
  const qs = parts.join('&');
  return `/${state.scope}/${path}?${qs}`;
}

/** Read a query param WITHOUT decoding it (decoding would turn `%3A` inside an arg into a separator). */
export function rawQueryParam(search: string, name: string): string | null {
  for (const pair of search.replace(/^\?/, '').split('&')) {
    const eq = pair.indexOf('=');
    const key = eq === -1 ? pair : pair.slice(0, eq);
    if (key === name) return eq === -1 ? '' : pair.slice(eq + 1);
  }
  return null;
}

/** Match `staking/:asset` against `staking/eth`. */
export function matchPath(pattern: string, path: string): Record<string, string> | null {
  const a = pattern.split('/').filter(Boolean);
  const b = path.split('/').filter(Boolean);
  if (a.length !== b.length) return null;
  const params: Record<string, string> = {};
  for (const [i, seg] of a.entries()) {
    const actual = b[i]!;
    if (seg.startsWith(':')) params[seg.slice(1)] = decodeURIComponent(actual);
    else if (seg !== actual) return null;
  }
  return params;
}

/** Parse one sheet segment (`kind:arg:arg`). Unknown or invalid → null. */
export function parseSheet(nav: Nav, segment: string): SheetValue | null {
  const [kind, ...raw] = segment.split(':');
  const def = kind ? nav.sheetRegistry.get(kind) : undefined;
  if (!kind || !def) return null;
  const args = parseShape(def.args, raw.map(decodeURIComponent));
  return args ? { kind, args } : null;
}

/** Parse the sheet param. An invalid entry drops itself and everything above it. */
export function parseSheets(nav: Nav, param: string | null): SheetValue[] {
  const out: SheetValue[] = [];
  for (const segment of (param ?? '').split(',').filter(Boolean)) {
    const sheet = parseSheet(nav, segment);
    if (!sheet) break;
    out.push(sheet);
  }
  return out;
}

/** Internal (canonical) URL → state. `null` when the path matches no screen. */
export function parseInternal(nav: Nav, pathname: string, sheetsParam: string | null): NavState | null {
  const [scope, ...rest] = pathname.split('/').filter(Boolean);
  const mod = scope ? nav.modules[scope] : undefined;
  if (!scope || !mod) return null;

  const restPath = rest.join('/');
  for (const [name, screen] of Object.entries(screensOf(mod))) {
    const raw = matchPath(screen.path, restPath);
    if (!raw) continue;
    const params = screen.args ? parseNamed(screen.args as Shape, raw) : {};
    if (!params) return null;
    return { scope, screen: name, params, sheets: parseSheets(nav, sheetsParam) };
  }
  return null;
}
