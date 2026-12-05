/**
 * The declarative navigation schema.
 *
 *   defineGuards  → named checks with the args they need
 *   defineFeature → shared screens + sheets, usable by any module
 *   defineModule  → a scope with its own tabs, screens, sheets and config
 *   defineNav     → composition root: modules + public links + legacy rules
 *
 * Schema files import nothing from any UI framework, so codegen, backend link
 * builders and conformance tests can import them directly.
 */
import type { InferShape, Shape } from './codec.ts';

// ---------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------

export type GuardsDef = { readonly [name: string]: Shape };

export function defineGuards<const G extends GuardsDef>(guards: G): G {
  return guards;
}

/** A loosely typed sheet reference, used at runtime boundaries. */
export interface SheetValue {
  kind: string;
  args: Record<string, unknown>;
}

export type GuardResult =
  | true
  /** Drop this entry and everything above it. */
  | 'drop'
  /** Replace this entry (and everything above it) with other sheets. */
  | { redirect: SheetValue[] }
  /** Stop: remember the link, show login, replay afterwards. */
  | { login: true };

/** Guard names whose required args are all provided (with compatible types) by `A`. */
export type CompatibleGuards<G extends GuardsDef, A> = {
  [N in keyof G & string]: [keyof G[N]] extends [keyof A]
    ? Pick<A, keyof G[N] & keyof A> extends InferShape<G[N]>
      ? N
      : never
    : never;
}[keyof G & string];

/** Every guard implemented, each receiving exactly the args it declared. */
export type GuardImpls<G extends GuardsDef> = {
  [N in keyof G]: (args: InferShape<G[N]>) => GuardResult | Promise<GuardResult>;
};

// ---------------------------------------------------------------------------
// Screens and sheets
// ---------------------------------------------------------------------------

export interface ScreenBase {
  readonly path: string;
  readonly args?: Shape;
}

export interface SheetBase {
  readonly args: Shape;
}

type ArgsOfScreen<S> = S extends { readonly args: infer A extends Shape } ? InferShape<A> : {};

export type SheetRefOf<S extends Record<string, SheetBase>> = {
  [K in keyof S & string]: { kind: K; args: InferShape<S[K]['args']> };
}[keyof S & string];

type ScreensInput<G extends GuardsDef, Sc extends Record<string, ScreenBase>, Extra> = {
  [K in keyof Sc]: Sc[K] & {
    /** Screen shown below this one when it is opened by a deep link. */
    readonly parent?: (keyof Sc & string) | (keyof Extra & string);
    readonly requires?: readonly CompatibleGuards<G, ArgsOfScreen<Sc[K]>>[];
  };
};

/**
 * Sheets are inferred as `name → args shape` through a reverse-mapped type, so
 * `parent` lambdas get correctly typed args without annotations.
 */
type ShapeMap = Record<string, Shape>;

type SheetsInput<G extends GuardsDef, S extends ShapeMap, Extra extends ShapeMap> = {
  [K in keyof S]: {
    readonly args: S[K];
    /** Sheet synthesized below this one when it is opened by a deep link. */
    readonly parent?: (args: InferShape<S[K]>) => SheetRefOf<SheetsOut<S & Extra>>;
    readonly requires?: readonly CompatibleGuards<G, InferShape<S[K]>>[];
    /** Named data dependencies (queries) to prefetch. Implemented per platform. */
    readonly data?: readonly string[];
  };
};

/** Inverse of SheetsOut. */
type ArgsMap<T extends Record<string, SheetBase>> = { [K in keyof T]: T[K]['args'] };

/** What a feature/module exposes: `name → { args }`. */
export type SheetsOut<S extends ShapeMap> = { [K in keyof S]: { readonly args: S[K] } };

export interface Feature<
  G extends GuardsDef = GuardsDef,
  Sc extends Record<string, ScreenBase> = Record<string, ScreenBase>,
  S extends Record<string, SheetBase> = Record<string, SheetBase>,
> {
  readonly kind: 'feature';
  readonly guards: G;
  readonly screens: Sc;
  readonly sheets: S;
}

export function defineFeature<
  const G extends GuardsDef,
  const Sc extends Record<string, ScreenBase>,
  const S extends ShapeMap,
>(
  guards: G,
  def: {
    screens: Sc & NoInfer<ScreensInput<G, Sc, {}>>;
    sheets: SheetsInput<G, S, {}>;
  },
): Feature<G, Sc, SheetsOut<S>> {
  validatePaths(def.screens as Record<string, ScreenBase>);
  return { kind: 'feature', guards, screens: def.screens as Sc, sheets: def.sheets as unknown as SheetsOut<S> };
}

// ---------------------------------------------------------------------------
// Modules (scopes)
// ---------------------------------------------------------------------------

export interface Module<
  Id extends string = string,
  F extends Feature = Feature,
  Sc extends Record<string, ScreenBase> = Record<string, ScreenBase>,
  S extends Record<string, SheetBase> = Record<string, SheetBase>,
  C extends Record<string, unknown> = Record<string, unknown>,
> {
  readonly kind: 'module';
  readonly id: Id;
  readonly uses: F;
  readonly config: C;
  readonly requires: readonly string[];
  readonly tabs: readonly string[];
  readonly screens: Sc;
  readonly sheets: S;
}

export function defineModule<
  const Id extends string,
  const F extends Feature,
  const Sc extends Record<string, ScreenBase>,
  const S extends ShapeMap,
  const C extends Record<string, unknown>,
>(def: {
  id: Id;
  uses: F;
  config: C;
  /** Checked before the module's code is even downloaded. */
  requires?: readonly CompatibleGuards<F['guards'], {}>[];
  tabs: NoInfer<readonly ((keyof Sc & string) | (keyof F['screens'] & string))[]>;
  screens: Sc & NoInfer<ScreensInput<F['guards'], Sc, F['screens']>>;
  sheets: SheetsInput<F['guards'], S, ArgsMap<F['sheets']>>;
}): Module<Id, F, Sc, SheetsOut<S>, C> {
  validatePaths(def.screens as Record<string, ScreenBase>);
  return {
    kind: 'module',
    id: def.id,
    uses: def.uses,
    config: def.config,
    requires: def.requires ?? [],
    tabs: def.tabs,
    screens: def.screens as Sc,
    sheets: def.sheets as unknown as SheetsOut<S>,
  };
}

// ---------------------------------------------------------------------------
// Composition root
// ---------------------------------------------------------------------------

type UnionToIntersection<U> = (U extends unknown ? (x: U) => 0 : never) extends (x: infer I) => 0 ? I : never;

/** Module sheets are namespaced: `podcasts.episode`. Shared sheets stay plain: `item`. */
export type ModuleSheets<M extends Record<string, Module>> = UnionToIntersection<
  {
    [Id in keyof M & string]: {
      [K in keyof M[Id]['sheets'] & string as `${Id}.${K}`]: M[Id]['sheets'][K];
    };
  }[keyof M & string]
>;

export type AllSheets<F extends Feature, M extends Record<string, Module>> = F['sheets'] & ModuleSheets<M>;

/** `'/l/episode/:showId/:n'` → `'showId' | 'n'` */
export type PathParams<P extends string> = P extends `${string}:${infer K}/${infer Rest}`
  ? K | PathParams<Rest>
  : P extends `${string}:${infer K}`
    ? K
    : never;

/** Link targets use raw strings; they are validated by the sheet's codecs at runtime. */
type RawSheetRef<All extends Record<string, SheetBase>> = {
  [K in keyof All & string]: { kind: K; args: { [A in keyof All[K]['args']]?: string } };
}[keyof All & string];

export interface LinkTarget<Scope extends string, All extends Record<string, SheetBase>> {
  scope: Scope;
  screen?: string;
  params?: Record<string, string>;
  sheets?: RawSheetRef<All>[];
}

type LinksInput<L, Scope extends string, All extends Record<string, SheetBase>> = {
  [P in keyof L & string]: (params: Record<PathParams<P>, string>) => LinkTarget<Scope, All>;
};

export type LegacyRule =
  /** URLs written with schema version <= `upTo` used `from` as a sheet name. */
  | { readonly kind: 'renameSheet'; readonly upTo: number; readonly from: string; readonly to: string }
  /** Old path shapes are rewritten into public links, which the link table then resolves. */
  | { readonly kind: 'path'; readonly pattern: string; readonly to: (params: Record<string, string>) => string };

export interface Nav<
  F extends Feature = Feature,
  M extends Record<string, Module> = Record<string, Module>,
  L = Record<string, unknown>,
> {
  readonly version: number;
  readonly shared: F;
  readonly modules: M;
  readonly links: L;
  readonly legacy: readonly LegacyRule[];
  /** Flat runtime registry, built once. Keys are namespaced sheet kinds. */
  readonly sheetRegistry: ReadonlyMap<string, RegisteredSheet>;
}

export interface RegisteredSheet {
  readonly kind: string;
  readonly module: string | null;
  readonly args: Shape;
  readonly requires: readonly string[];
  readonly data: readonly string[];
  readonly parent?: (args: Record<string, unknown>) => SheetValue;
}

export function defineNav<
  const F extends Feature,
  const M extends Record<string, Module>,
  const L,
>(def: {
  version: number;
  shared: F;
  modules: M & { [K in keyof M]: { id: K } };
  links: LinksInput<L, keyof M & string, AllSheets<F, M>>;
  legacy?: readonly LegacyRule[];
}): Nav<F, M, L> {
  return {
    version: def.version,
    shared: def.shared,
    modules: def.modules,
    links: def.links as L,
    legacy: def.legacy ?? [],
    sheetRegistry: buildRegistry(def.shared, def.modules),
  };
}

// ---------------------------------------------------------------------------
// Derived types for application code
// ---------------------------------------------------------------------------

type NavAllSheets<N extends Nav> = AllSheets<N['shared'], N['modules']>;

export type SheetKindOf<N extends Nav> = keyof NavAllSheets<N> & string;

export type ArgsOf<N extends Nav, K extends SheetKindOf<N>> = InferShape<NavAllSheets<N>[K]['args']>;

/** Discriminated union of every sheet in the app. */
export type SheetOf<N extends Nav> = { [K in SheetKindOf<N>]: { kind: K; args: ArgsOf<N, K> } }[SheetKindOf<N>];

export type ModuleIdOf<N extends Nav> = keyof N['modules'] & string;

/** What code inside one module may open: shared sheets + its own, never another module's. */
export type ScopedSheetKind<N extends Nav, Id extends ModuleIdOf<N>> =
  | (keyof N['shared']['sheets'] & string)
  | Extract<SheetKindOf<N>, `${Id}.${string}`>;

export type GuardNameOf<N extends Nav> = keyof N['shared']['guards'] & string;

// ---------------------------------------------------------------------------
// Runtime helpers
// ---------------------------------------------------------------------------

function validatePaths(screens: Record<string, ScreenBase>): void {
  for (const [name, screen] of Object.entries(screens)) {
    for (const param of screen.path.match(/:([A-Za-z0-9_]+)/g) ?? []) {
      const key = param.slice(1);
      if (!screen.args || !(key in screen.args)) {
        throw new Error(`Screen "${name}": path param ":${key}" has no codec in args`);
      }
    }
  }
}

type AnySheetDef = SheetBase & {
  parent?: (a: Record<string, unknown>) => SheetValue;
  requires?: readonly string[];
  data?: readonly string[];
};

function buildRegistry(shared: Feature, modules: Record<string, Module>): Map<string, RegisteredSheet> {
  const registry = new Map<string, RegisteredSheet>();

  const add = (module: string | null, local: string, def: AnySheetDef, localNames: Set<string>) => {
    const kind = module ? `${module}.${local}` : local;
    const parent = def.parent;
    registry.set(kind, {
      kind,
      module,
      args: def.args,
      requires: def.requires ?? [],
      data: def.data ?? [],
      // A parent name is local to where the sheet was declared: own module first, then shared.
      ...(parent
        ? {
            parent: (args: Record<string, unknown>) => {
              const ref = parent(args);
              return { kind: module && localNames.has(ref.kind) ? `${module}.${ref.kind}` : ref.kind, args: ref.args };
            },
          }
        : {}),
    });
  };

  const sharedSheets = shared.sheets as Record<string, AnySheetDef>;
  for (const [name, def] of Object.entries(sharedSheets)) add(null, name, def, new Set());
  for (const [id, mod] of Object.entries(modules)) {
    const sheets = mod.sheets as Record<string, AnySheetDef>;
    const names = new Set(Object.keys(sheets));
    for (const [name, def] of Object.entries(sheets)) add(id, name, def, names);
  }
  return registry;
}
