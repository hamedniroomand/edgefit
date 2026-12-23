import { defineAsyncComponent } from 'vue';
import type { Component } from 'vue';

import Card from './Card.vue';
import CardGroup from './CardGroup.vue';
import Steps from './Steps.vue';

/**
 * The components that Markdown pages use by name. Card, CardGroup and Steps appear on many
 * pages. The others appear on one page each, so they load in their own chunk and the other
 * pages do not download them.
 */
export const globalComponents: Record<string, Component> = {
  Card,
  CardGroup,
  CareLabel: defineAsyncComponent(async () => (await import('./CareLabel.vue')).default),
  ChainCheck: defineAsyncComponent(async () => (await import('./ChainCheck.vue')).default),
  MarksPiece: defineAsyncComponent(async () => (await import('./MarksPiece.vue')).default),
  PackageSpools: defineAsyncComponent(async () => (await import('./PackageSpools.vue')).default),
  PackageTable: defineAsyncComponent(async () => (await import('./PackageTable.vue')).default),
  Steps,
};
