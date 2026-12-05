import { Component, computed, inject, input, signal } from '@angular/core';
import { CATALOG_SEARCH, SCOPE } from './scope';

/**
 * One shared page, mounted at /books/search and /podcasts/search.
 * It never checks which module it is in: the module's route provides SCOPE
 * (config) and CATALOG_SEARCH (behaviour).
 */
@Component({
  selector: 'app-search',
  template: `<!-- … -->`,
})
export class SearchPage {
  private scope = inject(SCOPE);
  private catalog = inject(CATALOG_SEARCH);

  /** Optional override from the URL (`withComponentInputBinding()`). */
  sort = input<'popular' | 'recent' | 'title'>();

  term = signal('');
  activeSort = computed(() => this.sort() ?? this.scope.defaultSort);

  run() {
    return this.catalog.search(this.term(), this.activeSort());
  }
}
