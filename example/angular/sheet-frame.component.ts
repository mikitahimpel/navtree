import { Component, Injector, computed, inject, input, type Type } from '@angular/core';
import { NgComponentOutlet } from '@angular/common';
import { SCOPE, SCOPE_PROVIDERS, type ScopeConfig } from './scope';

/**
 * ModalController creates modals with the ROOT injector, so they cannot see
 * route-level providers like SCOPE. Every sheet is rendered through this frame,
 * which builds the right scoped injector. It is also the place for shared sheet
 * chrome, a loading skeleton and an error boundary.
 */
@Component({
  selector: 'app-sheet-frame',
  imports: [NgComponentOutlet],
  template: `<ng-container *ngComponentOutlet="component(); inputs: props(); injector: injector()" />`,
})
export class SheetFrame {
  component = input.required<Type<unknown>>();
  props = input<Record<string, unknown>>({});
  scope = input.required<ScopeConfig>();

  private parent = inject(Injector);

  injector = computed(() =>
    Injector.create({
      parent: this.parent,
      providers: [{ provide: SCOPE, useValue: this.scope() }, ...SCOPE_PROVIDERS[this.scope().id]],
    }),
  );
}
