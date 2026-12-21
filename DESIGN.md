# Design system: the fitting room

The docs site is a tailor's workroom. edgefit measures code against each runtime's pattern before it is cut and shipped. The home page is a green cutting mat with a pattern sheet, a tape measure and Tack, a hedgehog tailor. Docs pages are calm paper in the same room.

Tokens live in `docs/.vitepress/theme/tokens.css`. The docs frame is in `style.css`. Components carry their own scoped styles.

## Rules

1. **The world owns the frame. The column stays calm.** The mat, tape, pins and chalk appear on the home page, the nav, the sidebar and the footer. A docs column is paper and ink with one orange tacking thread on each h2. Put no props or decoration inside the reading column.
2. **Long text sits on paper.** Text of more than two lines never sits on the gridded mat; it goes on a paper piece (`--ef-paper`). Short headings and ledes may sit on the mat in chalk.
3. **Use semantic tokens.** Components use `--ef-paper*`, `--ef-on-mat*`, `--ef-status-*`, `--ef-focus` and `--target`, not raw colours. Those tokens switch for dark mode. Raw colours are only for printed objects that look the same at night, such as the pattern sheet and the tape.
4. **Colour has a job.**
   - Mat green is the ground and the brand.
   - Tape yellow is for measuring and for focus on the mat. It is never text on green.
   - Orange `#F06A2F` is the tacking thread: the h2 stitch, the logo pin and the pinned sidebar item. On light grounds, use `--ef-thread-line` for lines and `--ef-thread-text` for text.
   - Runtimes have one thread each (`--ef-target-*`), and every runtime keeps its line style everywhere: workerd solid, bun long dash, deno dot-dash, netlify-edge dotted, vercel-edge dash-dot-dot.
5. **Status is a pin plus a word.** Errors are `unsupported` and `mocked`; warnings are `mismatch`, `web` and `unknown`. Colour never carries status alone: there is always the category name or a mark. Pin heads are non-text colours (`--ef-*-pin`); status text uses `--ef-status-*`, which passes 4.5:1.
6. **Never claim safety.** A clean run says "No known incompatible reachable APIs found." Tack's payoff is "Measured. Nothing flagged.", never "it fits" or "safe".
7. **Type has four voices.**
   - Anybody, a variable font with a width axis, sets headings. The wordmark is Anybody 900, taken in on the width axis.
   - Jost sets body text at 17px, weight 450, line height 1.7 and a 68ch measure. Never use italic.
   - Kalam 700 is only for short chalk marks.
   - Commit Mono is only for code.
     All four are npm packages; there are no remote fonts.
8. **Motion: one authored moment, everything else is feedback.**
   - The hero moment is "measure, then take in": the tape unrolls, springs back, the word is taken in from width 150% to 108% (96% on phones), and the pins turn green 70ms apart.
   - Everything else answers the user. Keep it under 300ms with `--ef-ease-out`.
   - Gate hover with `(hover: hover) and (pointer: fine)`. A hover that moves something also needs `(prefers-reduced-motion: no-preference)`; colour changes do not.
   - Press scales to 0.97.
   - There are no scroll-triggered entrances.
   - Under `prefers-reduced-motion: reduce`, show the end state at once.
9. **Focus is always visible.** Use a 2px outline with a 2px offset in `--ef-focus`: mat green on paper by day, tape yellow on the mat and at night. Pick by what is behind the ring, not what is inside it: a card on the mat has its ring outside the card, so it uses `--ef-focus-on-mat`; a control inside a paper piece on the mat uses `--ef-focus-on-paper`. Code blocks are dark in both schemes, so focus inside them is tape and is drawn inside the box. Field and select edges use `--ef-control-edge`, which is 3:1 against paper.
10. **Tack is a character, not a logo.** Tack's poses are states of the check: idle, scan, clean, unsupported, mocked, mismatch, unknown, sleep, hero and wave. Use Tack once per section at most, where the pose means something. Tack never says anything the data does not support. `TackSprite` is mounted once per page by the layout, never inside `display: none`. A Tack with a `label` is a button that emits `poke`; the parent decides what a press does.
11. **Phones are designed, not squeezed.** At 390px:
    - the hero stacks: sheet, Tack, copy, with the tape in its own lane on the right;
    - tap targets are at least 44px;
    - the mat's side numbers are hidden from the text column;
    - nothing scrolls sideways except code and tables, inside their own boxes.
12. **Copy is plain.** Use short sentences, real facts and real numbers, and no hype words. Personality comes from the drawings and the microcopy, not from adjectives.

## Pieces

| Piece                            | Where                                                    |
| -------------------------------- | -------------------------------------------------------- |
| Tokens, fonts                    | `theme/tokens.css`                                       |
| Docs frame, cards, steps, notes  | `theme/style.css`                                        |
| Hero, wordmark, tape, the moment | `components/HomeHero.vue`, `components/hero/`            |
| Tack                             | `components/tack/` (one sprite per page, `<use>` copies) |
| The fitting demo                 | `components/ChainCheck.vue`, `widgets.css`               |
| Status marks                     | `components/MarksPiece.vue`                              |
| Package results                  | `components/PackageSpools.vue`, `spools.data.ts`         |
| GitHub Action and exit codes     | `components/CareLabel.vue`                               |
| Logo and favicon                 | `docs/public/icon.svg`, `apple-touch-icon.png`           |
| Social image                     | `docs/public/og-image.png`, rendered from the hero       |
