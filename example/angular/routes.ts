import { inject } from '@angular/core';
import { Router, type Route, type Routes, type UrlTree } from '@angular/router';
import { resolveUrl, screensOf, type Module } from '../../src/core';
import { nav } from '../nav/nav';
import { SCREEN_COMPONENTS } from './components';
import { GUARDS } from './guards';
import { SCOPE, SCOPE_CONFIGS, SCOPE_PROVIDERS, type ModuleId } from './scope';

/** `/books/...`, `/podcasts/...`: one lazy subtree per module, with its scope provided. */
function moduleEntry(mod: Module): Route {
  const id = mod.id as ModuleId;
  return {
    path: id,
    // canMatch runs BEFORE the module chunk downloads.
    canMatch: mod.requires.map((name) => async () => {
      const result = await inject(GUARDS)[name as keyof typeof nav.shared.guards]({} as never);
      return result === true || inject(Router).parseUrl('/');
    }),
    providers: [{ provide: SCOPE, useValue: SCOPE_CONFIGS[id] }, ...SCOPE_PROVIDERS[id]],
    loadChildren: async () => buildModuleRoutes(mod),
  };
}

function buildModuleRoutes(mod: Module): Routes {
  const own = SCREEN_COMPONENTS[mod.id as ModuleId] as Record<string, Route['loadComponent']>;
  const shared = SCREEN_COMPONENTS.shared as Record<string, Route['loadComponent']>;
  const toRoute = ([name, screen]: [string, { path: string }]): Route => ({
    path: screen.path,
    loadComponent: own[name] ?? shared[name],
  });
  const all = Object.entries(screensOf(mod));
  return [
    {
      path: '',
      loadComponent: () => import('./tabs.shell').then((m) => m.TabsShell), // renders inject(SCOPE).tabs
      children: all.filter(([n]) => mod.tabs.includes(n) || screensOf(mod)[n]?.path.includes('/')).map(toRoute),
    },
    ...all.filter(([n]) => !mod.tabs.includes(n) && !screensOf(mod)[n]?.path.includes('/')).map(toRoute),
  ];
}

/** Public links and legacy URLs: resolve with the core pipeline, then redirect to the canonical URL. */
const resolveToCanonical = async (): Promise<UrlTree> => {
  const router = inject(Router);
  const target = router.getCurrentNavigation()?.initialUrl.toString() ?? location.pathname + location.search;
  const out = await resolveUrl(nav, target, { guards: inject(GUARDS) });
  if (out.pendingLogin) sessionStorage.setItem('pendingLink', out.pendingLogin);
  return router.parseUrl(out.pendingLogin ? '/login' : out.url);
};

export const routes: Routes = [
  ...Object.values(nav.modules).map(moduleEntry),
  { path: 'l', children: [{ path: '**', canActivate: [resolveToCanonical], children: [] }] },
  { path: 'items', children: [{ path: '**', canActivate: [resolveToCanonical], children: [] }] }, // legacy v1
  { path: '', pathMatch: 'full', redirectTo: 'books/home' },
  { path: '**', canActivate: [resolveToCanonical], children: [] },
];
