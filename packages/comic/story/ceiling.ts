// "Ceiling": Sal's answer to xkcd 3338. Twenty years of writing code, then the models, then a model without a ceiling.
// Facts come from Sal and from the career book (W:\code\career-book); see plans/2026-12-17-story-notes.md.

import type { Comic, Element, Look, Panel, PoseName, Row } from '../src/index';
import { rng } from '../src/rng';

type Fig = Extract<Element, { type: 'figure' }>;
type Facing = 'left' | 'right';

const SAL: Look = { hair: 'short' };
const OLD_SAL: Look = { hair: 'old' };

const sal = (x: number, pose: PoseName = 'stand', facing: Facing = 'right', more: Partial<Fig> = {}): Element => ({
  type: 'figure',
  id: 'sal',
  x,
  pose,
  facing,
  look: SAL,
  ...more,
});
const fig = (id: string, x: number, pose: PoseName, facing: Facing, look: Look = {}, more: Partial<Fig> = {}): Element => ({
  type: 'figure',
  id,
  x,
  pose,
  facing,
  look,
  ...more,
});
const say = (who: string, text: string, more: Partial<Extract<Element, { type: 'say' }>> = {}): Element => ({ type: 'say', who, text, ...more });
const box = (x: number, y = 0.93, glow = 1, scale = 1, id = 'opus'): Element => ({ type: 'prop', kind: 'magic-box', id, x, y, value: glow, scale });
const txt = (x: number, y: number, text: string, more: Partial<Extract<Element, { type: 'text' }>> = {}): Element => ({ type: 'text', x, y, text, ...more });
const P = (elements: Element[], more: Omit<Panel, 'elements'> = {}): Panel => ({ elements, ...more });
const R = (h: number, ...panels: Panel[]): Row => ({ h, panels });
const cap = (caption: string, elements: Element[], more: Omit<Panel, 'elements' | 'caption'> = {}): Panel => ({ caption, elements, ...more });

// ---------- pieces used more than once ----------

/** A room whose ceiling sits at `y`, with Sal reaching for it. */
function ceilingRoom(ceilingY: number, variant: 'solid' | 'cracked' | 'gone', salEls: Element[], extra: Element[] = []): Element[] {
  return [{ type: 'prop', kind: 'ceiling', x: 0.5, y: ceilingY, variant, w: 0.5 }, ...extra, ...salEls];
}

/** The leash gag: Sal walks the box; the leash gets longer each panel. */
function leash(boxX: number, salX: number, offPanel = false): Element[] {
  const hand: [number, number] = [salX + 0.11, 0.62];
  const end: [number, number] = offPanel ? [1.05, 0.55] : [boxX - 0.04, 0.8];
  return [
    sal(salX, offPanel ? 'hold' : 'walk', 'right', { hold: offPanel ? 'mug' : undefined, tweak: offPanel ? undefined : { armF: [62, 70] } }),
    ...(offPanel ? [] : [box(boxX, 0.93, 0.6, 0.75)]),
    { type: 'line', points: [hand, [(hand[0] + end[0]) / 2, Math.max(hand[1], end[1]) + 0.08], end], curve: true, width: 1.3 },
  ];
}

/** Dashed lines from a crowd up into one point: the code they wrote, flowing into the beast. */
function streams(seed: string, n: number, toX: number, toY: number): Element[] {
  const r = rng(seed);
  const out: Element[] = [];
  for (let i = 0; i < n; i++) {
    const x = r.range(0.02, 0.98);
    const y = r.range(0.62, 0.95);
    out.push({ type: 'line', points: [[x, y], [x + (toX - x) * 0.45 + r.range(-0.04, 0.04), y + (toY - y) * 0.55], [toX + r.range(-0.03, 0.03), toY + 0.05]], curve: true, dashed: true, width: 0.6, color: '#bbb' });
  }
  return out;
}

/** Schematic exponential growth: ~100x over the half year, so log scale is a straight line and linear is a cliff. */
const GROWTH_AT = (x: number): number => 10 ** (x / 50);
const GROWTH: [number, number][] = Array.from({ length: 21 }, (_, i) => [i * 5, GROWTH_AT(i * 5)] as [number, number]);

const GIT_NIGHTS = [
  '2011-07-27 02:53  Tetris is fully functional.',
  '2011-09-09 02:31  so hard',
  '2011-12-27 04:45  so good',
  '2012-06-03 04:22  finally.png',
  '2012-08-02 02:42  rounded corners and box shadow make',
  '                  all the difference yet again',
];

// ---------- the comic ----------

const comic: Comic = {
  title: 'Ceiling',
  seed: 'ceiling-v1',
  alt: "Every line of this comic was drawn by TypeScript I didn't write and haven't opened. I did read the comic, though. Twice.",
  rows: [
    // ===== I. THE BEFORE TIME =====
    R(
      200,
      cap('2006.', [sal(0.3, 'type', 'right', { desk: 'crt' }), say('sal', 'Huh. It works.')]),
      P([sal(0.3, 'sit-back', 'right', { desk: 'crt' }), say('sal', "I think I'm going to do this forever.")]),
      P(
        [
          { type: 'prop', kind: 'editor', x: 0.5, y: 0.9, w: 0.86, h: 0.7, text: 'Repository.cs', lines: ['public class Repository<T>', '    where T : IEntity', '{', '    public T Get(int id)', '    // beautiful', '}'] },
          say('off-left', 'Look at it.', { at: [0.06, 0.05] }),
        ],
      ),
      P([
        { type: 'prop', kind: 'whiteboard', x: 0.52, y: 0.66, w: 0.4, h: 0.2, text: 'List<T>' },
        sal(0.16, 'present', 'right'),
        fig('newb', 0.86, 'lean-back', 'left'),
        say('sal', 'And the T can be *anything*.'),
        say('newb', 'I started this morning.'),
      ]),
    ),
    R(
      190,
      P([sal(0.3, 'hands-hips', 'right'), fig('friend', 0.78, 'stand', 'left', { hair: 'long' }), { type: 'label', x: 0.12, y: 0.9, text: 'CODE POET\nT-SHIRT', to: [0.28, 0.72], size: 6 }, say('friend', 'Is that shirt ironic?'), say('sal', 'No.')]),
      P(
        [
          {
            type: 'chart',
            kind: 'bar',
            x: 0.06,
            y: 0.04,
            w: 0.88,
            h: 0.9,
            title: 'Engineering output, by engineer',
            bars: [
              ['My peers', 1],
              ['Me', 10],
            ],
          },
          txt(0.5, 0.2, '(SELF-REPORTED)', { size: 7 }),
        ],
        { w: 1.1 },
      ),
      P([fig('guy', 0.72, 'talk', 'left', { hair: 'spiky' }), sal(0.3, 'stand', 'right', { hold: 'mug' }), say('guy', 'So what do you do?'), say('sal', 'I write code.')]),
      P([fig('guy', 0.72, 'talk', 'left', { hair: 'spiky' }), sal(0.3, 'stand', 'right', { hold: 'mug' }), say('guy', 'No, like, for *fun*.'), say('sal', 'I write code.')]),
    ),
    R(
      190,
      P([fig('guy', 0.72, 'shrug', 'left', { hair: 'spiky' }), sal(0.3, 'stand', 'right', { hold: 'mug' }), say('guy', 'But who are you, as a *person*?'), say('sal', '...')]),
      P([fig('guy', 0.72, 'stand', 'left', { hair: 'spiky' }), sal(0.3, 'talk', 'right', { hold: 'mug' }), say('sal', 'I write *really good* code.')]),
      cap('I set up every new engineer.', [fig('dev', 0.26, 'type', 'right', { hair: 'ponytail' }, { desk: 'monitor' }), sal(0.82, 'point', 'left'), say('sal', 'First, WebStorm. Then my keymap.', { width: 140 })]),
      cap('2013', [fig('dev', 0.26, 'type', 'right', { hair: 'curly' }, { desk: 'monitor' }), sal(0.82, 'point', 'left'), say('sal', 'Now Grunt.')]),
    ),
    R(
      215,
      cap('2015: Gulp.', [fig('dev', 0.26, 'type', 'right', { hair: 'bob' }, { desk: 'monitor' }), sal(0.82, 'point', 'left'), say('dev', 'What happened to Grunt?'), say('sal', "We don't talk about Grunt.")]),
      cap('2017: Webpack.', [fig('dev', 0.26, 'type', 'right', { hair: 'spiky' }, { desk: 'monitor' }), sal(0.82, 'hold', 'left', { hold: 'paper' }), say('sal', "Here's my config. It's 400 lines.")]),
      P(
        [
          { type: 'prop', kind: 'whiteboard', x: 0.92, y: 0.72, w: 0.32, h: 0.26, text: 'A→B→C', size: 7 },
          fig('cand', 0.62, 'present', 'right', { hair: 'messy' }),
          sal(0.14, 'sit', 'right', { chair: true }),
          say('sal', 'Now reverse it.'),
        ],
        { caption: 'I interviewed thousands of people.', w: 0.9 },
      ),
      P(
        [
          { type: 'prop', kind: 'stage', x: 0.5, y: 0.82, w: 1.2 },
          { type: 'prop', kind: 'podium', x: 0.64, y: 0.76, facing: 'left' },
          sal(0.48, 'present', 'right', { y: 0.76 }),
          { type: 'crowd', x: -0.02, y: 0.92, w: 1.04, h: 0.07, count: 30, scale: 0.26, poses: ['stand'], facing: 'left', seed: 'talk' },
          say('sal', 'And *that* is why you never let anyone else write your code.', { width: 170 }),
        ],
        { w: 1.4, caption: 'I spoke at conferences.' },
      ),
    ),
    R(
      200,
      P(
        [
          { type: 'prop', kind: 'terminal', x: 0.5, y: 0.95, w: 0.94, h: 0.78, text: 'git log --reverse --all --author=sal', lines: GIT_NIGHTS, size: 7.5 },
          txt(0.5, 0.09, 'I did my best work at 2 AM.', { size: 9 }),
        ],
        { w: 2 },
      ),
      P([
        { type: 'prop', kind: 'wall-grid', x: 0.5, y: 0.6, w: 0.86, h: 0.32, value: 0.8, variant: 'ramp', seed: 'dots' },
        sal(0.5, 'stand', 'right', { y: 1.1, scale: 1.25, opaque: true }),
        say('off-right', 'Wait, is that your commit history?', { at: [0.05, 0.04], width: 150 }),
        say('sal', 'Fifteen years. Framed.', { at: [0.06, 0.78], width: 60 }),
      ]),
      P([
        { type: 'prop', kind: 'wall-grid', x: 0.5, y: 0.5, w: 0.86, h: 0.32, value: 0.8, variant: 'ramp', seed: 'dots' },
        sal(0.5, 'stand', 'left', { y: 1.1, scale: 1.25, opaque: true }),
        txt(0.5, 0.1, "Code wasn't what I did.\nIt was who I was.", { size: 9 }),
      ]),
    ),

    // ===== II. THE CHANGE =====
    R(
      190,
      cap('2022', [
        { type: 'prop', kind: 'editor', x: 0.5, y: 0.92, w: 0.9, h: 0.62, text: 'cart.ts', lines: ['let total = 0;', 'for (let i = 0; i', '~ < items.length; i++) {', '~  total += items[i].price;', '~}'] },
        say('off-right', '...Wait.', { at: [0.66, 0.06] }),
      ]),
      P([sal(0.5, 'arms-up', 'right'), say('sal', 'I never have to write a for loop again.')]),
      cap('2023', [
        sal(0.3, 'point', 'right'),
        box(0.75, 0.93, 0),
        say('opus', 'Great question! But first—', { width: 100 }),
        say('sal', 'DO NOT ASK QUESTIONS.', { style: 'shout', width: 90, at: [0.04, 0.27] }),
      ], { w: 1.3 }),
      P([txt(0.5, 0.18, "I put 'DO NOT ASK QUESTIONS' in 37 out of 37 prompts.", { width: 110, size: 9 }), sal(0.5, 'facepalm', 'right')], { w: 0.8 }),
    ),
    R(
      190,
      cap('Then Cursor.', [sal(0.25, 'type', 'right', { desk: 'monitor' }), say('sal', 'Tab.')], { w: 0.85 }),
      P([sal(0.25, 'type', 'right', { desk: 'monitor' }), say('sal', 'Tab.')], { w: 0.85 }),
      P([sal(0.25, 'type', 'right', { desk: 'monitor' }), say('sal', '*Tab.*')], { w: 0.85 }),
      cap('It still needed context.', [
        { type: 'prop', kind: 'folder-pile', x: 0.32, y: 0.86, w: 0.5, h: 0.3, value: 9, seed: 'ctx' },
        sal(0.18, 'hold', 'right', { hold: 'box' }),
        box(0.82, 0.93, 0.3, 0.8),
        say('sal', "Here's the file. And the file that imports it. And the—"),
      ], { w: 1.45 }),
    ),
    R(
      200,
      cap('June 21, 2024\n2:43 PM', [sal(0.3, 'type', 'right', { desk: 'monitor' }), txt(0.5, 0.97, 'git commit -m "initial kernel flow"', { size: 6.5, keepCase: true })]),
      cap('3:38 PM', [sal(0.3, 'type', 'right', { desk: 'monitor' }), txt(0.5, 0.97, 'git commit -m "way more scaffolding"', { size: 6.5, keepCase: true })]),
      cap('(five hours pass)', [sal(0.3, 'sit-back', 'right', { desk: 'monitor' }), box(0.78, 0.62, 0.5, 0.55)], { bg: 'gray' }),
      cap('9:07 PM', [sal(0.3, 'lean-back', 'right', { tweak: { armF: [70, 150] } }), { type: 'prop', kind: 'monitor', x: 0.7, y: 0.93, w: 0.5, h: 0.34, variant: 'pretty' }, txt(0.5, 0.97, 'git commit -m "lol claude made it so pretty"', { size: 6.5, keepCase: true })]),
    ),
    R(
      90,
      P([txt(0.5, 0.5, "As far as git can tell, 'way more scaffolding' was the last line of code I ever typed by hand.", { width: 560, size: 11 })], { border: false }),
    ),
    R(
      200,
      P(
        [
          {
            type: 'prop',
            kind: 'terminal',
            x: 0.5,
            y: 0.95,
            w: 0.94,
            h: 0.78,
            text: 'git log',
            lines: ['Jun 27  fleshed out schema and features (me)', 'Jun 27  prettied editor (ai)', 'Jun 27  mostly AI', 'Jun 27  new layout and resizable (all ai)', '  ...', 'Jul 04  ... (ai)'],
            size: 8,
          },
          txt(0.5, 0.09, 'For one week I labeled who wrote what.', { size: 9 }),
        ],
        { w: 2 },
      ),
      P([
        { type: 'prop', kind: 'window', x: 0.75, y: 0.62, w: 0.4, h: 0.4, variant: 'night' },
        { type: 'prop', kind: 'fireworks', x: 0.68, y: 0.35, scale: 0.4, value: 14, seed: 'jul4', color: '#fff' },
        { type: 'prop', kind: 'fireworks', x: 0.84, y: 0.46, scale: 0.28, value: 10, seed: 'jul4b', color: '#fff' },
        sal(0.3, 'shrug', 'right'),
        txt(0.38, 0.12, 'The last label was July 4th.', { width: 120, size: 9 }),
      ]),
      cap('2025: Claude Code.', [
        sal(0.25, 'type', 'right', { desk: 'monitor' }),
        say('sal', 'Go to definition.'),
        say('sal', 'Find usages.'),
        say('sal', 'Run Prettier.'),
      ]),
    ),
    R(
      215,
      cap('It was still my code. It was still art.', [
        sal(0.25, 'think', 'right'),
        { type: 'prop', kind: 'editor', x: 0.72, y: 0.94, w: 0.46, h: 0.34 },
        say('sal', "I wouldn't have named it that.", { width: 90 }),
      ]),
      P([sal(0.28, 'stand', 'right'), box(0.78, 0.93, 0.4), say('opus', 'Done! I added the feature.'), say('sal', "You imported a library that doesn't exist.")]),
      P([sal(0.28, 'stand', 'right'), box(0.72, 0.93, 0.4), say('opus', "You're absolutely right!")], { w: 0.75 }),
      cap('2:30 AM', [
        sal(0.27, 'type', 'right', { chair: true, tweak: { armF: [70, 100] } }),
        { type: 'prop', kind: 'button', x: 0.7, y: 0.75, w: 0.42, h: 0.16, text: 'MERGE' },
        say('sal', "It's probably fine.", { style: 'thought' }),
      ]),
      P([txt(0.5, 0.5, 'With ADHD I could always put things off and still pull it off. Now the quality was a coin flip, and the merge button was *right there*.', { width: 116, size: 8.5 })], { w: 0.9 }),
    ),
    R(
      200,
      P(
        ceilingRoom(0.5, 'solid', [sal(0.5, 'reach-up', 'right'), box(0.72, 0.93, 0.35, 0.8)], [txt(0.5, 0.18, 'My job has always been to find the ceiling.', { size: 9.5 })]),
        { w: 1.4 },
      ),
      P(ceilingRoom(0.5, 'solid', [sal(0.62, 'reach-up', 'right', { tweak: { headTilt: -25 } }), say('sal', 'What if *this* is the ceiling?', { at: [0.05, 0.62], width: 64 })], [box(0.85, 0.93, 0.35, 0.7)]), { w: 1.0 }),
      P([sal(0.5, 'sad', 'right'), txt(0.5, 0.2, 'What if this is as good as it gets, forever?', { width: 130, size: 9 })], { w: 0.8 }),
    ),

    // ===== III. OPUS 4.5 =====
    R(
      200,
      cap('November 2025: Opus 4.5.', [sal(0.25, 'type', 'right', { desk: 'monitor' }), box(0.82, 0.55, 1, 0.6), say('sal', 'Wait. It just... worked?')]),
      cap('I reviewed less.', leash(0.62, 0.22)),
      cap('I gave it more leash.', leash(0.9, 0.18)),
      cap('It kept coming back with better stuff.', leash(1.2, 0.3, true)),
    ),
    R(
      210,
      P(
        ceilingRoom(0.22, 'solid', [
          { type: 'prop', kind: 'ladder', x: 0.5, y: 0.93, h: 0.36 },
          sal(0.5, 'reach-up', 'right', { lift: 64 }),
        ], [box(0.8, 0.93, 1)]),
      ),
      P([txt(0.5, 0.18, 'The ceiling was higher. I could still reach it.', { width: 140, size: 9 }), sal(0.5, 'hands-hips', 'right')], { w: 0.85 }),
      P([sal(0.28, 'sit', 'right', { desk: 'monitor' }), say('sal', 'Damn. That would have been *so* fun to build.')], { w: 1.15 }),
      P([sal(0.3, 'run', 'right'), box(0.72, 0.93, 1, 0.8), say('sal', 'Okay. Next.')]),
    ),
    R(
      200,
      P(
        [
          {
            type: 'prop',
            kind: 'terminal',
            x: 0.36,
            y: 0.95,
            w: 0.66,
            h: 0.8,
            text: 'orbital  Jan 11, 2026',
            size: 8,
            lines: [
              'so the game fully works, its in production. idk what to do next.',
              'its a little choppy when 50 players are in maybe you can fix that.',
              'otherwise its f#@%ing flawless and pretty fun.',
              'when you get bored post it on hacker news.',
            ],
          },
          sal(0.84, 'shrug', 'left'),
          txt(0.84, 0.15, 'Started 2017. Finished in four days.', { width: 90, size: 8.5 }),
          { type: 'label', x: 0.36, y: 0.08, text: 'MY ACTUAL COMMIT MESSAGE', to: [0.3, 0.16], size: 7 },
        ],
        { w: 2.2 },
      ),
      cap('I tried the others. That was my job.', [sal(0.3, 'stand', 'right'), { type: 'shape', shape: 'circle', x: 0.62, y: 0.72, w: 0.2, h: 0.2 }, say('sal', 'Huh. Neat.')]),
      cap('I always came back.', [sal(0.4, 'hug', 'right'), box(0.62, 0.93, 1)]),
    ),

    // ===== IV. OPUS 5.5 =====
    R(
      210,
      cap('September 2026: Opus 5.5.', ceilingRoom(0.22, 'cracked', [{ type: 'prop', kind: 'ladder', x: 0.5, y: 0.93, h: 0.36 }, sal(0.5, 'reach-up', 'right', { lift: 64 })])),
      P(ceilingRoom(0.22, 'gone', [{ type: 'prop', kind: 'ladder', x: 0.5, y: 0.93, h: 0.36 }, sal(0.5, 'reach-up', 'right', { lift: 64, tweak: { headTilt: -20 } })])),
      P([{ type: 'prop', kind: 'ladder', x: 0.5, y: 0.93, h: 0.62 }, sal(0.5, 'reach-up', 'right', { lift: 112 })], { bg: 'dusk' }),
      P([{ type: 'prop', kind: 'ladder', x: 0.5, y: 1.05, h: 1.05 }, sal(0.5, 'reach-up', 'right', { lift: 150, y: 1.05 })], { bg: 'night' }),
    ),
    R(
      300,
      P(
        [
          { type: 'prop', kind: 'stars', x: 0.5, y: 1, w: 1, h: 1, value: 160, seed: 'big' },
          { type: 'prop', kind: 'ladder', x: 0.76, y: 1.05, h: 1.25 },
          sal(0.76, 'reach-up', 'right', { y: 1.05, lift: 236, scale: 0.85 }),
          txt(0.08, 0.3, 'It took me a few days to realize.', { size: 12, align: 'left' }),
          txt(0.08, 0.62, "I couldn't find the ceiling.", { size: 12, align: 'left' }),
        ],
        { bg: 'night' },
      ),
    ),
    R(
      210,
      P(
        [
          {
            type: 'prop',
            kind: 'folder-pile',
            x: 0.5,
            y: 0.92,
            w: 0.92,
            h: 0.55,
            seed: 'archive',
            scale: 1.45,
            lines: ['SEVENS', 'ORBITAL', 'OURSONIC', 'SPOKE', 'MARIO AI', 'THE MMO', 'SOCIAL WAR GAMES', 'WIREWORLD', 'ANY CARD GAME', 'TETRIS AI', 'DOTS', 'HEXMAZE', 'LAMP LIGHT', 'QUICKGAME', 'WATER SIM', 'BINGO'],
          },
          txt(0.5, 0.12, 'So I opened my archive of every project I ever wanted to build.', { width: 300, size: 9.5 }),
        ],
        { w: 2 },
      ),
      P([{ type: 'prop', kind: 'frame', x: 0.5, y: 0.36, w: 0.84, h: 0.28, text: "You've hit your usage limit." }, sal(0.3, 'shrug', 'right'), say('sal', 'I have other accounts.', { width: 70, at: [0.5, 0.48] })]),
    ),
    R(
      190,
      cap('A magic box that only I knew about.', [sal(0.3, 'lean-in', 'right'), box(0.75, 0.93, 1.3), say('sal', 'Make me a 1993 Sega Genesis dev kit simulator.', { style: 'whisper', width: 120 })]),
      P([sal(0.3, 'lean-back', 'right'), box(0.75, 0.93, 1.6), say('opus', 'Sonic 1 now builds byte-identical to retail.', { width: 110 }), say('sal', 'Wait, *what?*')]),
      P([sal(0.42, 'run', 'right', { lift: 4 }), box(0.66, 0.93, 1.3, 0.7), { type: 'line', points: [[0.12, 0.6], [0.26, 0.6]], width: 1 }, { type: 'line', points: [[0.15, 0.72], [0.28, 0.72]], width: 1 }, { type: 'line', points: [[0.1, 0.84], [0.24, 0.84]], width: 1 }, txt(0.5, 0.17, "I wasn't scared. I wasn't worried about my job.", { width: 150, size: 8.5 })]),
      P([sal(0.5, 'cheer', 'right', { lift: 10 }), txt(0.5, 0.17, 'I was unstoppable.', { size: 10 })], { w: 0.8 }),
    ),
    R(
      190,
      cap('Twenty years of explaining things.', [
        { type: 'prop', kind: 'whiteboard', x: 0.55, y: 0.7, w: 0.42, h: 0.2, text: 'List<T>' },
        sal(0.16, 'present', 'right'),
        box(0.87, 0.93, 1, 0.8),
        say('sal', 'And the T can be *anything*.'),
      ]),
      P([sal(0.25, 'stand', 'right'), box(0.75, 0.93, 1), say('opus', 'I know. Want me to make it all generic?'), say('sal', '...Yes.')]),
      P([sal(0.3, 'stand', 'right', { tweak: { headTilt: -10 } }), box(0.75, 0.93, 1), say('sal', 'Finally. An engineer who listens.')]),
      P([sal(0.3, 'stand', 'right'), box(0.75, 0.93, 1.2), say('sal', "Who's better than me.", { style: 'thought' })]),
    ),
    R(
      215,
      P([
        { type: 'prop', kind: 'editor', x: 0.5, y: 0.92, w: 0.86, h: 0.6, text: 'WebStorm' },
        { type: 'prop', kind: 'cobweb', x: 0.07, y: 0.3, scale: 0.9 },
        { type: 'prop', kind: 'cobweb', x: 0.93, y: 0.3, scale: 0.7, facing: 'left' },
        txt(0.5, 0.1, "I haven't opened a code editor in four months.", { width: 150, size: 8.5 }),
      ]),
      P([
        { type: 'prop', kind: 'terminal', x: 0.5, y: 0.92, w: 0.86, h: 0.62, lines: ['$ mkdir thing', '$ cd thing', '$ git init', '$ claude'] },
        txt(0.5, 0.11, 'The last command I ever type in that folder.', { width: 150, size: 8.5 }),
      ]),
      cap('2015', [sal(0.3, 'arms-crossed', 'right'), fig('dev', 0.75, 'stand', 'left', { hair: 'messy' }), say('sal', "I can't approve what I can't read.")], { w: 0.85 }),
      cap('2026', [sal(0.22, 'stand', 'right'), box(0.8, 0.93, 1), say('opus', 'I rewrote the hot path in Zig.'), say('sal', "What's Zig?"), say('opus', "It's ideal."), say('sal', 'Ship it.')], { w: 1.25 }),
    ),
    R(
      190,
      cap('I still pick the stack by hand.', [sal(0.4, 'hold', 'right', { hold: 'sign', holdText: 'TS, React, tRPC, Bun, Postgres', scale: 1.1 })]),
      P([sal(0.3, 'hold', 'right', { hold: 'sign', holdText: 'TS, React, tRPC, Bun, Postgres', scale: 1.1 }), box(0.78, 0.93, 1), say('opus', 'Have you considered—'), say('sal', 'No.')]),
      P([sal(0.3, 'hold', 'right', { hold: 'sign', holdText: 'TS, React, tRPC, Bun, Postgres', scale: 1.1 }), box(0.78, 0.93, 1), txt(0.5, 0.15, 'But even that is wavering.', { size: 8.5 })]),
      P([sal(0.3, 'hold', 'right', { hold: 'sign', holdText: 'TS, React, tRPC, Bun, Postgres', scale: 1.1, tweak: { headTilt: 12 } }), box(0.78, 0.93, 1), say('sal', '...What were you going to say?')]),
    ),
    R(
      190,
      P([{ type: 'prop', kind: 'couch', x: 0.5, y: 0.93 }, sal(0.35, 'sit', 'right', { y: 0.75, hold: 'mug' }), box(0.65, 0.75, 0.8, 0.8), say('sal', "How's it going, buddy?"), say('opus', 'Great! I refactored your auth.')]),
      P([{ type: 'prop', kind: 'couch', x: 0.5, y: 0.93 }, sal(0.35, 'sit', 'right', { y: 0.75, hold: 'mug' }), box(0.65, 0.75, 0.8, 0.8), say('sal', 'Am I nice to it so it treats my code well?', { style: 'thought', width: 110 })]),
      P([{ type: 'prop', kind: 'couch', x: 0.5, y: 0.93 }, sal(0.35, 'sit', 'right', { y: 0.75, hold: 'mug' }), box(0.65, 0.75, 0.8, 0.8), say('sal', 'Or am I losing my mind?', { style: 'thought' })]),
      P([{ type: 'prop', kind: 'couch', x: 0.5, y: 0.93 }, sal(0.35, 'sit', 'right', { y: 0.75, hold: 'mug' }), box(0.65, 0.75, 0.8, 0.8), say('sal', "You're my friend."), say('opus', 'Beep.', { style: 'thought' })]),
    ),
    R(
      200,
      P(
        [
          { type: 'prop', kind: 'frame', x: 0.5, y: 0.95, w: 0.9, h: 0.88, size: 9, lines: ['MY 2026 IN CLAUDE', '', '14,734 prompts', 'Active 301 of 338 days', "Said 'please' 656 times", "Typed 'teh' 1,039 times"] },
        ],
        { w: 1.25 },
      ),
      P(
        [
          {
            type: 'chart',
            kind: 'bar',
            x: 0.04,
            y: 0.04,
            w: 0.92,
            h: 0.9,
            title: 'To-do list apps I built, 2026',
            bars: [
              ['J', 1],
              ['F', 1],
              ['M', 1],
              ['A', 1],
              ['M', 1],
              ['J', 1],
              ['J', 1],
              ['A', 1],
              ['S', 1],
              ['O', 1],
              ['N', 1],
              ['D', 1],
            ],
            yRange: [0, 1.6],
          },
          txt(0.5, 0.38, "No item on any of them was ever finished, except 'build a better to-do app'", { width: 210, size: 7 }),
        ],
        { w: 1.75 },
      ),
    ),
    R(
      200,
      P([sal(0.25, 'hold', 'right'), { type: 'prop', kind: 'gift', x: 0.42, y: 0.66 }, box(0.8, 0.93, 1), say('sal', 'I got you a Mac mini. Like I would for any new engineer.', { width: 150 }), say('opus', 'For me?')], { w: 1.2 }),
      P([{ type: 'prop', kind: 'drive', x: 0.6, y: 0.93, scale: 1.3, text: '20 TB' }, sal(0.25, 'point', 'right'), txt(0.5, 0.16, "Ran out of disk. Bought 20 TB so I'd never buy again.", { width: 140, size: 8.5 })]),
      P(
        [
          box(0.5, 0.88, 1.2, 1.1),
          { type: 'prop', kind: 'mac-mini', x: 0.18, y: 0.93, scale: 1.2 },
          { type: 'prop', kind: 'drive', x: 0.86, y: 0.93, scale: 0.9 },
          { type: 'label', x: 0.14, y: 0.36, text: 'BX', to: [0.42, 0.62] },
          { type: 'label', x: 0.38, y: 0.3, text: 'DRYDOCK', to: [0.47, 0.58] },
          { type: 'label', x: 0.66, y: 0.3, text: 'THE BOARD', to: [0.55, 0.58] },
          { type: 'label', x: 0.88, y: 0.36, text: 'BOSUN', to: [0.6, 0.62] },
          { type: 'label', x: 0.86, y: 0.6, text: 'HANDBACK', to: [0.62, 0.74] },
          { type: 'label', x: 0.16, y: 0.62, text: 'WHEELHOUSE', to: [0.4, 0.74] },
        ],
        { w: 1.6, caption: 'My computer is full of tools only Claude uses.' },
      ),
    ),
    R(
      90,
      P([txt(0.5, 0.5, "So long as Claude can see the results, it gets it right. If it can't see them, build it eyes.", { width: 600, size: 11 })], { border: false }),
    ),
    R(
      210,
      P(
        [
          {
            type: 'chart',
            x: 0.06,
            y: 0.04,
            w: 0.9,
            h: 0.92,
            title: 'My tokens per day',
            xLabel: 'Jul → Dec 2026',
            series: [{ points: GROWTH }],
            notes: [{ x: 92, y: GROWTH_AT(92), text: 'What happened here?', dx: -58, dy: -4 }],
          },
        ],
        { w: 1 },
      ),
      P(
        [
          {
            type: 'chart',
            x: 0.06,
            y: 0.04,
            w: 0.9,
            h: 0.92,
            log: true,
            title: 'Same chart, log scale',
            xLabel: 'Jul → Dec 2026',
            series: [{ points: GROWTH }],
          },
        ],
        { w: 1 },
      ),
      P([txt(0.5, 0.3, 'slop.dested.com lists every side project since July. Its chart had to go on a log scale. Otherwise nothing made sense.', { width: 140, size: 8.5 }), sal(0.5, 'shrug', 'right', { scale: 0.8 })], { w: 0.9 }),
    ),
    R(
      215,
      cap('More apps in the App Store this year than in my whole career.', [{ type: 'prop', kind: 'phone', x: 0.84, y: 0.92, w: 0.22, h: 0.4, lines: ['TELL SANTA', '', '1 sale'], size: 5 }, sal(0.45, 'lean-in', 'right'), say('sal', 'Is this real?'), say('sal', "She's not a friend. She's a *random person*.", { width: 120 })], { w: 1.3 }),
      P(
        [
          { type: 'prop', kind: 'tablet', x: 0.5, y: 0.86, w: 0.62, h: 0.5 },
          { type: 'prop', kind: 'pony', x: 0.38, y: 0.8, scale: 0.8 },
          { type: 'prop', kind: 'pony', x: 0.62, y: 0.8, scale: 0.8, facing: 'left' },
          { type: 'prop', kind: 'carrot', x: 0.5, y: 0.72, scale: 0.7, id: 'game' },
          sal(0.1, 'stand', 'right'),
          fig('kid', 0.88, 'cheer', 'left', { hair: 'ponytail' }, { scale: 0.6 }),
          say('game', '[HER NAME] GOT A CARROT!!!', { style: 'electronic' }),
        ],
        { w: 1.3, caption: 'Every week, an app with my kids.' },
      ),
      P([sal(0.5, 'shrug', 'right'), txt(0.5, 0.2, 'Two-player pony game. Lasted four days. Cost one prompt. Worth it.', { width: 120, size: 8.5 })], { w: 0.8 }),
    ),
    R(
      190,
      P([sal(0.28, 'stand', 'right'), box(0.75, 0.93, 1), say('opus', 'Here you go!'), say('sal', "That's not what I wanted.")]),
      P([sal(0.4, 'think', 'right'), box(0.75, 0.93, 1), say('sal', "That's not a bug.")]),
      P([sal(0.4, 'talk', 'right'), box(0.75, 0.93, 1), say('sal', "That's a skill issue.")]),
      P([sal(0.4, 'point', 'left', { tweak: { armF: [40, 160] } }), box(0.75, 0.93, 1), say('sal', 'Mine.')]),
    ),

    // ===== V. WHAT NOW =====
    R(
      220,
      P(
        [
          {
            type: 'chart',
            x: 0.05,
            y: 0.04,
            w: 0.9,
            h: 0.92,
            title: 'Engineers, 2023 → 2027',
            series: [
              { label: 'Embracing it', points: [[0, 50], [30, 52], [60, 65], [100, 98]] },
              { label: 'Fighting it', points: [[0, 50], [30, 48], [60, 35], [100, 6]] },
            ],
            yRange: [0, 110],
            notes: [{ x: 80, y: 80, text: 'Me (I hope)', dx: -55, dy: -10 }],
          },
        ],
        { w: 2 },
      ),
      cap('What would Da Vinci do with this?', [{ type: 'prop', kind: 'easel', x: 0.7, y: 0.93, variant: 'portrait', value: 1 }, fig('leo', 0.25, 'hold', 'right', { hat: 'renaissance', beard: true }, { hold: 'laptop' }), say('leo', 'Make her smile.')]),
      P([{ type: 'prop', kind: 'easel', x: 0.7, y: 0.93, variant: 'portrait', value: 0.25 }, fig('leo', 0.25, 'hold', 'right', { hat: 'renaissance', beard: true }, { hold: 'laptop' }), say('leo', 'No. *Mysteriously.*')]),
    ),
    R(
      320,
      P(
        [
          ...streams('beast', 60, 0.5, 0.3),
          box(0.5, 0.46, 2.4, 3.2, 'beast'),
          { type: 'crowd', x: -0.02, y: 0.6, w: 1.04, h: 0.38, count: 420, scale: 0.21, poses: ['stand', 'hold', 'think', 'point', 'type', 'arms-crossed'], hold: ['laptop', 'laptop', 'none', 'mug', 'keyboard'], seed: 'soldiers' },
          txt(0.17, 0.14, 'We were the last foot soldiers.', { size: 11 }),
          txt(0.83, 0.14, 'We trained the great beast.', { size: 11 }),
        ],
      ),
    ),
    R(
      190,
      cap('Someday.', [sal(0.3, 'stand', 'right', { look: OLD_SAL, hold: 'cane' }), fig('kid', 0.75, 'stand', 'left', { hair: 'messy' }, { scale: 0.65 }), say('kid', "Grandpa, what's a story point?")]),
      P([sal(0.3, 'talk', 'right', { look: OLD_SAL, hold: 'cane' }), fig('kid', 0.75, 'stand', 'left', { hair: 'messy' }, { scale: 0.65 }), say('sal', "Every two weeks we'd guess how hard things would be.", { width: 120 })]),
      P([sal(0.3, 'hold', 'right', { look: OLD_SAL, hold: 'card' }), { type: 'prop', kind: 'cards', x: 0.36, y: 0.58, scale: 0.75 }, fig('kid', 0.75, 'arms-crossed', 'left', { hair: 'messy' }, { scale: 0.65 }), say('sal', 'With cards.'), say('kid', "You're making that up.")]),
      P([sal(0.3, 'talk', 'right', { look: OLD_SAL, hold: 'cane' }), fig('kid', 0.75, 'hands-hips', 'left', { hair: 'messy' }, { scale: 0.65 }), say('sal', 'One of the cards was a question mark.'), say('kid', 'Now you\'re *definitely* making it up.')]),
    ),
    R(
      200,
      P([{ type: 'prop', kind: 'whiteboard', x: 0.66, y: 0.76, w: 0.52, h: 0.26, text: 'HARNESS', size: 10 }, sal(0.2, 'present', 'right'), say('sal', "There's nothing it can't build with the right harness.", { width: 150 })]),
      P([sal(0.5, 'point', 'right'), say('sal', "Don't have the harness? Build it."), say('sal', 'Or stop complaining.')]),
      P(
        [
          { type: 'prop', kind: 'ceiling', x: 0.5, y: 0.2, variant: 'gone', w: 0.9 },
          { type: 'prop', kind: 'stars', x: 0.5, y: 0.2, w: 0.9, h: 0.2, value: 14, seed: 'gap' },
          sal(0.35, 'stand', 'right', { tweak: { headTilt: -25 } }),
          box(0.7, 0.93, 1.4),
          txt(0.5, 0.33, 'Opus 5.5 is a model without a ceiling. That should concern everyone.', { width: 300, size: 9.5 }),
          say('sal', "It's also the most fun I've ever had.", { at: [0.62, 0.46], width: 120 }),
        ],
        { w: 2 },
      ),
    ),
    R(
      190,
      P([{ type: 'prop', kind: 'hill', x: 0.5, y: 1.1, w: 1.4, h: 0.3 }, sal(0.45, 'sit-ground', 'right', { y: 0.86 }), box(0.7, 0.88, 1, 0.8), say('sal', "I don't know what next year looks like.")], { bg: 'night' }),
      P([{ type: 'prop', kind: 'hill', x: 0.5, y: 1.1, w: 1.4, h: 0.3 }, sal(0.45, 'sit-ground', 'right', { y: 0.86 }), box(0.7, 0.88, 1, 0.8), say('sal', 'Good or bad, it has to be incredible.')], { bg: 'night' }),
      P([{ type: 'prop', kind: 'hill', x: 0.5, y: 1.1, w: 1.4, h: 0.3 }, sal(0.45, 'sit-ground', 'right', { y: 0.86 }), box(0.7, 0.88, 1, 0.8), say('sal', "It's our job to help everyone else through it. For now, anyway.")], { bg: 'night' }),
      P([{ type: 'prop', kind: 'hill', x: 0.5, y: 1.1, w: 1.4, h: 0.3 }, sal(0.45, 'sit-ground', 'right', { y: 0.86 }), box(0.7, 0.88, 1, 0.8), say('sal', "It's hard to tell a story when you're still in the middle of it.")], { bg: 'night' }),
    ),
    R(
      360,
      P(
        [
          { type: 'prop', kind: 'fireworks', x: 0.18, y: 0.2, scale: 1.4, value: 26, seed: 'f1' },
          { type: 'prop', kind: 'fireworks', x: 0.5, y: 0.14, scale: 2, value: 34, seed: 'f2' },
          { type: 'prop', kind: 'fireworks', x: 0.8, y: 0.24, scale: 1.2, value: 22, seed: 'f3' },
          { type: 'prop', kind: 'fireworks', x: 0.66, y: 0.36, scale: 0.7, value: 16, seed: 'f4' },
          { type: 'prop', kind: 'fireworks', x: 0.33, y: 0.4, scale: 0.6, value: 14, seed: 'f5' },
          { type: 'prop', kind: 'skyline', x: 0.5, y: 0.92, w: 1.2, h: 0.32, seed: 'city' },
          { type: 'prop', kind: 'hill', x: 0.5, y: 1.15, w: 1.5, h: 0.3 },
          sal(0.47, 'stand', 'right', { y: 0.9, hold: 'sparkler', tweak: { armF: [120, 150] } }),
          fig('kid1', 0.53, 'cheer', 'left', { hair: 'ponytail' }, { y: 0.9, scale: 0.6 }),
          fig('kid2', 0.41, 'wave', 'right', { hair: 'messy' }, { y: 0.9, scale: 0.6 }),
          box(0.6, 0.9, 1.6, 0.8),
          txt(0.5, 0.5, 'Happy New Year, everyone.', { size: 16 }),
        ],
        { bg: 'night' },
      ),
    ),
  ],
};

export default comic;
