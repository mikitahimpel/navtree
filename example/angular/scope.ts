import { InjectionToken, type Provider } from '@angular/core';
import { nav, type AppNav } from '../nav/nav';

export type ModuleId = keyof AppNav['modules'] & string;

export interface ScopeConfig {
  id: ModuleId;
  tabs: readonly string[];
  defaultSort: 'popular' | 'recent' | 'title';
  mediaType: string;
}

/** Provided per module route subtree. Shared pages inject it instead of branching on the module. */
export const SCOPE = new InjectionToken<ScopeConfig>('SCOPE');

/** Use a strategy token when modules differ in behaviour, not just config. */
export interface CatalogSearch {
  search(term: string, sort: ScopeConfig['defaultSort']): Promise<unknown[]>;
}
export const CATALOG_SEARCH = new InjectionToken<CatalogSearch>('CATALOG_SEARCH');

declare class BooksSearch implements CatalogSearch { search(): Promise<unknown[]>; }
declare class PodcastsSearch implements CatalogSearch { search(): Promise<unknown[]>; }

export const SCOPE_PROVIDERS: Record<ModuleId, Provider[]> = {
  books: [{ provide: CATALOG_SEARCH, useClass: BooksSearch }],
  podcasts: [{ provide: CATALOG_SEARCH, useClass: PodcastsSearch }],
};

/** Scope configs straight from the schema (used by SheetHost for modals). */
export const SCOPE_CONFIGS = Object.fromEntries(
  Object.values(nav.modules).map((m) => [m.id, { id: m.id, tabs: m.tabs, ...m.config }]),
) as Record<ModuleId, ScopeConfig>;
