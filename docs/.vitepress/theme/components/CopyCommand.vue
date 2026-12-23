<script setup lang="ts">
  import { ref, useTemplateRef } from 'vue';

  // A command on a hang tag, with a button that copies it.
  const props = defineProps<{ command: string }>();
  const state = ref<'idle' | 'copied' | 'selected'>('idle');
  const text = useTemplateRef<HTMLElement>('text');
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function copy(): Promise<void> {
    clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(props.command);
      state.value = 'copied';
    } catch {
      // Without clipboard access, select the command so it can be copied by hand.
      const selection = getSelection();
      if (selection !== null && text.value !== null) {
        selection.selectAllChildren(text.value);
      }
      state.value = 'selected';
    }
    timer = setTimeout(() => {
      state.value = 'idle';
    }, 1600);
  }
</script>

<template>
  <div
    class="ef-command"
    :class="{ 'is-copied': state === 'copied' }"
  >
    <span
      class="ef-command-hole"
      aria-hidden="true"
    />
    <span
      class="ef-command-prompt"
      aria-hidden="true"
      >$</span
    >
    <code
      ref="text"
      class="ef-command-text"
      >{{ command }}</code
    >
    <button
      type="button"
      class="ef-command-copy"
      :aria-label="`Copy the command ${command}`"
      @click="copy"
    >
      <span
        class="ef-command-label"
        :class="{ 'is-shown': state !== 'copied' }"
        aria-hidden="true"
        >Copy</span
      >
      <span
        class="ef-command-label"
        :class="{ 'is-shown': state === 'copied' }"
        aria-hidden="true"
        >Copied</span
      >
    </button>
    <span
      class="ef-visually-hidden"
      role="status"
      >{{
        state === 'copied'
          ? 'Copied'
          : state === 'selected'
            ? 'The command is selected. Copy it with your keyboard.'
            : ''
      }}</span
    >
  </div>
</template>

<style scoped>
  /* A tissue hang tag with a punched hole and a cut corner. */
  .ef-command {
    --ef-focus: var(--ef-mat);
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 10px;
    max-width: 100%;
    min-height: 56px;
    padding: 6px 6px 6px 36px;
    border-radius: 0 4px 4px 0;
    background: var(--ef-tissue);
    color: var(--ef-ink);
    clip-path: polygon(16px 0, 100% 0, 100% 100%, 16px 100%, 0 calc(100% - 16px), 0 16px);
    filter: drop-shadow(0 6px 10px rgb(5 30 18 / 0.35));
  }

  .ef-command-hole {
    position: absolute;
    top: 50%;
    left: 13px;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--ef-mat-deep);
    box-shadow:
      inset 0 1px 2px rgb(0 0 0 / 0.5),
      0 0 0 2px #d9e2dd;
    translate: 0 -50%;
  }

  .ef-command-prompt {
    color: var(--ef-ink-2);
    font-family: var(--vp-font-family-mono);
    font-size: 16px;
  }

  .ef-command-text {
    min-width: 0;
    overflow-x: auto;
    padding: 0;
    background: none;
    color: var(--ef-ink);
    font-family: var(--vp-font-family-mono);
    font-size: 16px;
    white-space: nowrap;
  }

  .ef-command-copy {
    position: relative;
    display: grid;
    flex: none;
    min-width: 76px;
    min-height: 44px;
    margin-left: auto;
    padding: 0 14px;
    border-radius: 4px;
    background: #e2e9e5;
    box-shadow: inset 0 0 0 1.5px rgb(20 32 43 / 0.2);
    color: var(--ef-ink);
    font-size: 15px;
    font-weight: 600;
    transition:
      background-color var(--ef-dur-fast) var(--ef-ease-out),
      color var(--ef-dur-fast) var(--ef-ease-out),
      scale var(--ef-dur-press) var(--ef-ease-out);
  }

  @media (hover: hover) and (pointer: fine) {
    .ef-command-copy:hover {
      background: #d4ded8;
    }
  }

  .ef-command-copy:active {
    scale: 0.96;
  }

  .is-copied .ef-command-copy {
    background: var(--ef-fit);
    box-shadow: none;
    color: #ffffff;
  }

  /* Both labels share one cell, so the button keeps its width when the label changes. */
  .ef-command-label {
    grid-area: 1 / 1;
    place-self: center;
    opacity: 0;
    translate: 0 4px;
    transition:
      opacity var(--ef-dur-fast) var(--ef-ease-out),
      translate var(--ef-dur-fast) var(--ef-ease-out);
  }

  .ef-command-label.is-shown {
    opacity: 1;
    translate: 0 0;
  }
</style>
