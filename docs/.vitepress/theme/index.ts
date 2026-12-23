import type { Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme-without-fonts';

import { globalComponents } from './components/registry.ts';
import ThemeLayout from './components/ThemeLayout.vue';

import './style.css';

export default {
  extends: DefaultTheme,
  Layout: ThemeLayout,
  enhanceApp({ app, router }): void {
    for (const [name, component] of Object.entries(globalComponents)) {
      app.component(name, component);
    }
    if (typeof document === 'undefined') {
      return;
    }
    // A new page settles in from below. A change of the hash on the same page does not run the
    // animation.
    let last = location.pathname;
    router.onAfterRouteChange = (): void => {
      if (location.pathname === last || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }
      last = location.pathname;
      document.querySelector('.VPDoc .content-container, .VPHome')?.animate(
        [
          { opacity: 0, transform: 'translateY(6px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 240, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
      );
    };
  },
} satisfies Theme;
