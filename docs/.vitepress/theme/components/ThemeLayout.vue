<script setup lang="ts">
  import { withBase } from 'vitepress';
  import DefaultTheme from 'vitepress/theme-without-fonts';

  import HomeHero from './HomeHero.vue';
  import Tack from './tack/Tack.vue';
  import TackSprite from './tack/TackSprite.vue';

  const { Layout } = DefaultTheme;
</script>

<template>
  <Layout>
    <template #home-hero-before>
      <HomeHero />
    </template>

    <!-- Tack waits at the end of every docs page, on the tape. -->
    <template #doc-after>
      <div
        class="ef-doc-end"
        aria-hidden="true"
      >
        <span class="ef-doc-end-tape" />
        <div class="ef-doc-end-tack">
          <Tack pose="idle" />
        </div>
      </div>
    </template>

    <template #not-found>
      <div class="ef-not-found">
        <div class="ef-not-found-tack">
          <Tack pose="unknown" />
        </div>
        <p class="ef-not-found-code">404</p>
        <h1 class="ef-not-found-title">This page is not on the pattern.</h1>
        <p class="ef-not-found-text">The link may be out of date, or the page has moved.</p>
        <p class="ef-not-found-links">
          <a :href="withBase('/')">Go to the home page</a>
          <a :href="withBase('/guide/')">Read the guide</a>
        </p>
      </div>
    </template>

    <template #layout-bottom>
      <TackSprite />
    </template>
  </Layout>
</template>

<style scoped>
  .ef-doc-end {
    position: relative;
    display: flex;
    align-items: flex-end;
    justify-content: flex-end;
    height: 120px;
    margin-top: 56px;
  }

  .ef-doc-end-tape {
    position: absolute;
    right: 0;
    bottom: 8px;
    left: 0;
    height: 14px;
    border: 1px solid var(--ef-tape-edge);
    border-radius: 2px;
    background:
      repeating-linear-gradient(90deg, var(--ef-ink) 0 1px, transparent 1px 24px) 0 0 / 100% 7px
        no-repeat,
      repeating-linear-gradient(90deg, rgb(20 32 43 / 0.55) 0 1px, transparent 1px 6px) 0 0 / 100%
        4px no-repeat,
      var(--ef-tape);
    opacity: 0.9;
  }

  .ef-doc-end-tack {
    position: relative;
    width: 118px;
    margin-right: 24px;
  }

  .ef-not-found {
    display: grid;
    justify-items: center;
    max-width: 640px;
    margin: 0 auto;
    padding: 48px 24px 120px;
    text-align: center;
  }

  .ef-not-found-tack {
    width: min(240px, 60vw);
  }

  .ef-not-found-code {
    margin: 8px 0 0;
    color: var(--ef-thread-text);
    font-family: var(--ef-font-chalk);
    font-size: 30px;
    font-weight: 700;
  }

  .ef-not-found-title {
    margin: 4px 0 0;
    font-family: var(--ef-font-display);
    font-size: clamp(30px, 5vw, 42px);
    font-weight: 850;
    font-stretch: 108%;
    line-height: 1.1;
    text-wrap: balance;
  }

  .ef-not-found-text {
    margin: 14px 0 0;
    color: var(--vp-c-text-2);
    font-size: 18px;
  }

  .ef-not-found-links {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px 28px;
    margin: 22px 0 0;
  }

  .ef-not-found-links a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: var(--vp-c-brand-1);
    font-weight: 600;
    text-decoration: underline;
    text-decoration-thickness: 2px;
    text-underline-offset: 5px;
  }
</style>
