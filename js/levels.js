// Sprout Bot levels. map: one string per row, digit = tile height, '.' = no tile.
// start: [x, y, dir] with dir 0=N 1=E 2=S 3=W. seeds: tiles to water.
// limits: slots available in MAIN / helper A (p1) / helper B (p2); 0 hides a helper.
(function (root) {
  'use strict';
  const LEVELS = [
    {
      name: 'First Sprout',
      hint: 'Tap ↑ to roll forward and 💧 to water. Then press Run.',
      map: ['0000'],
      start: [0, 0, 1], seeds: [[3, 0]],
      limits: { main: 8 },
    },
    {
      name: 'Corner Patch',
      hint: '↰ and ↱ turn the bot on the spot.',
      map: ['000', '..0', '..0'],
      start: [0, 0, 1], seeds: [[2, 2]],
      limits: { main: 8 },
    },
    {
      name: 'Garden Steps',
      hint: 'Rolling cannot climb. ⤴ hops up one step, or down any drop.',
      map: ['0123'],
      start: [0, 0, 1], seeds: [[3, 0]],
      limits: { main: 6 },
    },
    {
      name: 'Two Seeds',
      hint: 'Every seed needs water before the garden blooms.',
      map: ['00000'],
      start: [0, 0, 1], seeds: [[2, 0], [4, 0]],
      limits: { main: 8 },
    },
    {
      name: 'Over the Hill',
      hint: 'Hop up, roll across, hop down.',
      map: ['0122100'],
      start: [0, 0, 1], seeds: [[3, 0], [6, 0]],
      limits: { main: 10 },
    },
    {
      name: 'Helper A',
      hint: 'Put repeated moves in helper A, then call A from MAIN.',
      map: ['00000000'],
      start: [0, 0, 1], seeds: [[1, 0], [3, 0], [5, 0], [7, 0]],
      limits: { main: 4, p1: 3 },
    },
    {
      name: 'Square Bed',
      hint: 'Same pattern on every side. Let A handle one side.',
      map: ['0000', '0..0', '0..0', '0000'],
      start: [0, 0, 1], seeds: [[3, 0], [3, 3], [0, 3]],
      limits: { main: 3, p1: 5 },
    },
    {
      name: 'Long Climb',
      hint: 'A helper can be called more than once.',
      map: ['012345'],
      start: [0, 0, 1], seeds: [[5, 0]],
      limits: { main: 4, p1: 2 },
    },
    {
      name: 'Hedge Maze',
      hint: 'Look for the stretch that repeats.',
      map: ['0000', '...0', '0000', '0...', '0000'],
      start: [0, 0, 1], seeds: [[3, 0], [0, 2], [3, 4]],
      limits: { main: 11, p1: 4 },
    },
    {
      name: 'On Repeat',
      hint: 'A helper may call itself. It keeps going until the garden blooms.',
      map: ['000000000'],
      start: [0, 0, 1], seeds: [[1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [8, 0]],
      limits: { main: 2, p1: 3 },
    },
    {
      name: 'Molehills',
      hint: 'Hop, water, hop… and again.',
      map: ['0101010'],
      start: [0, 0, 1], seeds: [[1, 0], [3, 0], [5, 0]],
      limits: { main: 2, p1: 4 },
    },
    {
      name: 'The Mound',
      hint: 'Climb to the top, then down the far side.',
      map: ['00000', '01110', '01210', '01110', '00000'],
      start: [0, 2, 1], seeds: [[2, 2], [2, 4]],
      limits: { main: 9 },
    },
    {
      name: 'Two Helpers',
      hint: 'Helper B can do a job for helper A.',
      map: ['0000000', '0.0.0.0'],
      start: [0, 0, 1], seeds: [[0, 1], [2, 1], [4, 1], [6, 1]],
      limits: { main: 4, p1: 6, p2: 4 },
    },
    {
      name: 'Spiral Walk',
      hint: 'Each lap of the spiral looks almost the same…',
      map: ['00000', '....0', '000.0', '0...0', '00000'],
      start: [0, 0, 1], seeds: [[4, 0], [4, 4], [0, 4], [0, 2], [2, 2]],
      limits: { main: 8, p1: 4, p2: 2 },
    },
    {
      name: 'Terraces',
      hint: 'Stairs up, stairs down, water at every landing.',
      map: ['0123210'],
      start: [0, 0, 1], seeds: [[1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0]],
      limits: { main: 2, p1: 3 },
    },
    {
      name: 'Zig Zag',
      hint: 'Left, then right, then left again — two helpers make this short.',
      map: ['00...', '.00..', '..00.', '...00'],
      start: [0, 0, 1], seeds: [[1, 1], [2, 2], [3, 3], [4, 3]],
      limits: { main: 3, p1: 6, p2: 0 },
    },
    {
      name: 'Rooftops',
      hint: 'The bot hops down any drop, but only up one step at a time.',
      map: ['2121212', '......1', '......2'],
      start: [0, 0, 1], seeds: [[2, 0], [4, 0], [6, 0], [6, 2]],
      limits: { main: 6, p1: 4 },
    },
    {
      name: 'Courtyard',
      hint: 'Four sides, four corners. The statue in the middle is just for looks.',
      map: ['00000', '0...0', '0.1.0', '0...0', '00000'],
      start: [0, 0, 1], seeds: [[4, 0], [4, 4], [0, 4], [0, 0]],
      limits: { main: 2, p1: 4, p2: 4 },
    },
    {
      name: 'Twin Towers',
      hint: 'Climb a tower, water, come down, move on. Repeat.',
      map: ['0120120'],
      start: [0, 0, 1], seeds: [[2, 0], [5, 0], [6, 0]],
      limits: { main: 4, p1: 4 },
    },
    {
      name: 'Grand Garden',
      hint: 'Everything you have learned. Take your time.',
      map: ['00000', '0...0', '01110', '0...0', '00000'],
      start: [0, 0, 1], seeds: [[4, 0], [4, 4], [0, 4], [2, 2], [3, 2]],
      limits: { main: 9, p1: 6, p2: 2 },
    },
  ];
  if (typeof module !== 'undefined' && module.exports) module.exports = LEVELS;
  else root.LEVELS = LEVELS;
})(this);
