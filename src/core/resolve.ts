/**
 * The deep-link pipeline. Every platform runs the same steps:
 *
 *   raw URL → legacy rewrite → public link | internal URL → parse
 *           → synthesize parents → guards → canonical state (+ URL)
 *
 * The web runs this on every navigation (including popstate on history entries
 * written by older app versions). Native apps run it on universal/app links.
 */
import { parseNamed, type Shape } from './codec.ts';
import type { GuardImpls, GuardResult, GuardsDef, LinkTarget, Nav, SheetBase, SheetValue } from './define.ts';
import { matchPath, parseInternal, parseSheet, rawQueryParam, screensOf, serializeState, sheetKey, type NavState } from './url.ts';

export interface ResolveOutcome {
  state: NavState;
  /** Canonical internal URL. On the web: `history.replaceState` to it if it differs. */
  url: string;
  /** Set when a guard asked for login. Store it, show login, replay it afterwards. */
  pendingLogin: string | null;
  /** True when a legacy rule was applied. Track it to know when a rule can be retired. */
  legacy: boolean;
}

// ---------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------

export function defaultState(nav: Nav, scope?: string): NavState {
  const id = scope ?? Object.keys(nav.modules)[0]!;
  const mod = nav.modules[id]!;
  return { scope: id, screen: mod.tabs[0]!, params: {}, sheets: [] };
}

// ---------------------------------------------------------------------------
// Step 1: legacy rewrites
// ---------------------------------------------------------------------------

function applyLegacyPath(nav: Nav, pathname: string): string | null {
  for (const rule of nav.legacy) {
    if (rule.kind !== 'path') continue;
    const params = matchPath(rule.pattern, pathname);
    if (params) return rule.to(params);
  }
  return null;
}

function applySheetRenames(nav: Nav, sheetsParam: string | null, version: number): string | null {
  if (!sheetsParam) return sheetsParam;
  return sheetsParam
    .split(',')
    .map((segment) => {
      const [kind, ...rest] = segment.split(':');
      for (const rule of nav.legacy) {
        if (rule.kind === 'renameSheet' && version <= rule.upTo && rule.from === kind) {
          return [rule.to, ...rest].join(':');
        }
      }
      return segment;
    })
    .join(',');
}

// ---------------------------------------------------------------------------
// Step 2: public links
// ---------------------------------------------------------------------------

type LinkFn = (params: Record<string, string>) => LinkTarget<string, Record<string, SheetBase>>;

function resolveLink(nav: Nav, pathname: string): NavState | null {
  for (const [pattern, fn] of Object.entries(nav.links as Record<string, LinkFn>)) {
    const params = matchPath(pattern, pathname);
    if (!params) continue;
    const target = fn(params);
    const base = defaultState(nav, target.scope);
    const screenName = target.screen ?? base.screen;
    const screen = screensOf(nav.modules[target.scope]!)[screenName];
    if (!screen) return null;
    const screenParams = screen.args ? parseNamed(screen.args as Shape, target.params ?? {}) : {};
    if (!screenParams) return null;

    const sheets: SheetValue[] = [];
    for (const ref of target.sheets ?? []) {
      const def = nav.sheetRegistry.get(ref.kind);
      const args = def ? parseNamed(def.args, ref.args as Record<string, string>) : null;
      if (!args) break; // invalid link arg: keep what is valid below it
      sheets.push({ kind: ref.kind, args });
    }
    return { scope: target.scope, screen: screenName, params: screenParams, sheets };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Step 3: synthesize parents (a deep link to `review` gets `item` below it)
// ---------------------------------------------------------------------------

export function withParents(nav: Nav, sheets: SheetValue[]): SheetValue[] {
  const out: SheetValue[] = [];
  const push = (sheet: SheetValue, depth: number) => {
    if (depth > 10) throw new Error(`Parent chain too deep at "${sheet.kind}"`);
    const parent = nav.sheetRegistry.get(sheet.kind)?.parent?.(sheet.args);
    const below = out[out.length - 1];
    if (parent && !(below && sheetKey(nav, below) === sheetKey(nav, parent))) push(parent, depth + 1);
    out.push(sheet);
  };
  for (const sheet of sheets) push(sheet, 0);
  return out;
}

// ---------------------------------------------------------------------------
// Step 4: guards (run in parallel, cut at the first failure)
// ---------------------------------------------------------------------------

async function runGuardList<G extends GuardsDef>(
  nav: Nav,
  impls: GuardImpls<G>,
  names: readonly string[],
  args: Record<string, unknown>,
): Promise<GuardResult> {
  const guards = nav.shared.guards as GuardsDef;
  const results = await Promise.all(
    names.map((name) => {
      const shape = guards[name] ?? {};
      const picked = Object.fromEntries(Object.keys(shape).map((k) => [k, args[k]]));
      return (impls as Record<string, (a: unknown) => GuardResult | Promise<GuardResult>>)[name]!(picked);
    }),
  );
  return results.find((r) => r !== true) ?? true;
}

async function applyGuards<G extends GuardsDef>(
  nav: Nav,
  impls: GuardImpls<G>,
  state: NavState,
): Promise<{ state: NavState; login: boolean }> {
  const mod = nav.modules[state.scope]!;

  // Scope access first; on failure fall back to the first module.
  const scopeResult = await runGuardList(nav, impls, mod.requires, {});
  if (scopeResult !== true) {
    if (typeof scopeResult === 'object' && 'login' in scopeResult) return { state: defaultState(nav), login: true };
    return { state: defaultState(nav), login: false };
  }

  const results = await Promise.all(
    state.sheets.map((sheet) => runGuardList(nav, impls, nav.sheetRegistry.get(sheet.kind)!.requires, sheet.args)),
  );

  const sheets: SheetValue[] = [];
  for (const [i, result] of results.entries()) {
    if (result === true) {
      sheets.push(state.sheets[i]!);
      continue;
    }
    if (result === 'drop') break;
    if ('redirect' in result) {
      sheets.push(...result.redirect);
      break;
    }
    return { state: { ...state, sheets }, login: true };
  }
  return { state: { ...state, sheets }, login: false };
}

// ---------------------------------------------------------------------------
// The pipeline
// ---------------------------------------------------------------------------

export async function resolveUrl<G extends GuardsDef>(
  nav: Nav,
  rawUrl: string,
  ctx: { guards: GuardImpls<G> },
): Promise<ResolveOutcome> {
  const url = new URL(rawUrl, 'https://app.invalid');
  let pathname = url.pathname;
  let search = url.search;
  let legacy = false;

  // 1. Old path shapes → public links.
  const rewritten = applyLegacyPath(nav, pathname);
  if (rewritten) {
    const next = new URL(rewritten, 'https://app.invalid');
    pathname = next.pathname;
    search = next.search;
    legacy = true;
  }

  // 2. Public link, or internal URL (with sheet renames for old versions).
  let state = resolveLink(nav, pathname);
  if (!state) {
    const version = Number(rawQueryParam(search, 'v') ?? 1);
    const rawSheets = rawQueryParam(search, 's');
    const sheets = applySheetRenames(nav, rawSheets, version);
    if (version < nav.version && sheets !== rawSheets) legacy = true;
    state = parseInternal(nav, pathname, sheets) ?? defaultState(nav);
  }

  // 3. Parents, 4. guards.
  state = { ...state, sheets: withParents(nav, state.sheets) };
  const guarded = await applyGuards(nav, ctx.guards, state);
  const pendingLogin = guarded.login ? serializeState(nav, state) : null;

  return { state: guarded.state, url: serializeState(nav, guarded.state), pendingLogin, legacy };
}

/** Typed sheet parse for app code (e.g. a push payload). */
export { parseSheet };
