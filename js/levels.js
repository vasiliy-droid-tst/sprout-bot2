// Sprout Bot levels. map: one string per row, digit = tile height, '.' = no tile.
// start: [x, y, dir] with dir 0=N 1=E 2=S 3=W. seeds: tiles to water.
// limits: slots available in MAIN / helper A (p1) / helper B (p2); 0 hides a helper.
// Every level is an open field: the bot can roam anywhere, so the puzzle is
// finding a route — and a program — short enough to fit the slots.
(function (root) {
  'use strict';
  const LEVELS = [
    {
      name: 'Open Meadow',
      hint: 'Tap ↑ to roll forward and 💧 to water. Then press Run.',
      map: ['0000', '0000', '0000'],
      start: [0, 1, 1], seeds: [[3, 1]],
      limits: { main: 8 },
    },
    {
      name: 'Far Corner',
      hint: '↰ and ↱ turn the bot on the spot. Any route works.',
      map: ['0000', '0000', '0000', '0000'],
      start: [0, 0, 1], seeds: [[3, 3]],
      limits: { main: 10 },
    },
    {
      name: 'Little Hill',
      hint: 'Rolling cannot climb. ⤴ hops up one step, or down any drop.',
      map: ['0000', '0120', '0000'],
      start: [0, 1, 1], seeds: [[2, 1]],
      limits: { main: 6 },
    },
    {
      name: 'Scattered Seeds',
      hint: 'Every seed needs water. Plan a route that visits them all.',
      map: ['00000', '00000', '00000', '00000'],
      start: [0, 0, 1], seeds: [[2, 0], [4, 0], [4, 3]],
      limits: { main: 12 },
    },
    {
      name: 'Rolling Hills',
      hint: 'Over the hills or around them? The slots decide.',
      map: ['001100', '012210', '001100'],
      start: [0, 1, 1], seeds: [[3, 1], [5, 1]],
      limits: { main: 9 },
    },
    {
      name: 'Helper A',
      hint: 'Put a repeating pattern in helper A, then call A from MAIN.',
      map: ['00000000', '00000000', '00000000'],
      start: [0, 1, 1], seeds: [[1, 1], [3, 1], [5, 1], [7, 1]],
      limits: { main: 4, p1: 3 },
    },
    {
      name: 'Four Corners',
      hint: 'Three corners, one pattern.',
      map: ['00000', '00000', '00000', '00000', '00000'],
      start: [0, 0, 1], seeds: [[4, 0], [4, 4], [0, 4]],
      limits: { main: 3, p1: 6 },
    },
    {
      name: 'Big Climb',
      hint: 'A helper can be called more than once.',
      map: ['012345', '012345', '012345'],
      start: [0, 1, 1], seeds: [[5, 1]],
      limits: { main: 4, p1: 2 },
    },
    {
      name: 'Staircase',
      hint: 'The seeds run corner to corner. What does one step look like?',
      map: ['00000', '00000', '00000', '00000', '00000'],
      start: [0, 0, 1], seeds: [[1, 1], [2, 2], [3, 3], [4, 4]],
      limits: { main: 4, p1: 5 },
    },
    {
      name: 'On Repeat',
      hint: 'A helper may call itself. It keeps going until the garden blooms.',
      map: ['000000000', '000000000', '000000000'],
      start: [0, 1, 1], seeds: [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 1]],
      limits: { main: 2, p1: 3 },
    },
    {
      name: 'Molehills',
      hint: 'Hop, water, hop… and again.',
      map: ['0101010', '0101010', '0101010'],
      start: [0, 1, 1], seeds: [[1, 1], [3, 1], [5, 1]],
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
      name: 'Plough Lines',
      hint: 'Back and forth across the field, like ploughing.',
      map: ['00000', '00000', '00000', '00000', '00000'],
      start: [0, 0, 1], seeds: [[4, 0], [4, 2], [0, 2], [0, 4], [4, 4]],
      limits: { main: 11, p1: 3, p2: 3 },
    },
    {
      name: 'Garden Plots',
      hint: 'Up, down, up, down. Helper B can do a job for helper A.',
      map: ['0000000', '0000000', '0000000'],
      start: [0, 1, 1], seeds: [[1, 0], [2, 2], [3, 0], [4, 2], [5, 0], [6, 2]],
      limits: { main: 3, p1: 8, p2: 5 },
    },
    {
      name: 'Compass Rose',
      hint: 'North, east, south, west — out and back each time.',
      map: ['00000', '00000', '00000', '00000', '00000'],
      start: [2, 2, 0], seeds: [[2, 0], [4, 2], [2, 4], [0, 2]],
      limits: { main: 4, p1: 6, p2: 2 },
    },
    {
      name: 'Terraces',
      hint: 'Stairs up, stairs down, water at every landing.',
      map: ['0123210', '0123210', '0123210'],
      start: [0, 1, 1], seeds: [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1]],
      limits: { main: 2, p1: 3 },
    },
    {
      name: 'Long Diagonal',
      hint: 'The staircase again, on a bigger field. Can A repeat itself?',
      map: ['000000', '000000', '000000', '000000', '000000', '000000'],
      start: [0, 0, 1], seeds: [[1, 1], [2, 2], [3, 3], [4, 4], [5, 5]],
      limits: { main: 2, p1: 6 },
    },
    {
      name: 'Rooftops',
      hint: 'The bot hops down any drop, but only up one step at a time.',
      map: ['2121212', '1212121', '2121212'],
      start: [0, 0, 1], seeds: [[2, 0], [4, 0], [6, 0], [6, 2]],
      limits: { main: 6, p1: 4 },
    },
    {
      name: 'Courtyard',
      hint: 'Four sides, four corners. The tower in the middle is too tall to climb.',
      map: ['00000', '00000', '00200', '00000', '00000'],
      start: [0, 0, 1], seeds: [[4, 0], [4, 4], [0, 4], [0, 0]],
      limits: { main: 2, p1: 4, p2: 4 },
    },
    {
      name: 'Twin Towers',
      hint: 'Climb a tower, water, come down, move on. Repeat.',
      map: ['0120120', '0120120', '0120120'],
      start: [0, 1, 1], seeds: [[2, 1], [5, 1], [6, 1]],
      limits: { main: 4, p1: 4 },
    },
    {
      name: 'Grand Garden',
      hint: 'Everything you have learned. Take your time.',
      map: ['000000', '011110', '012210', '012210', '011110', '000000'],
      start: [0, 0, 1], seeds: [[5, 0], [5, 5], [0, 5], [2, 2], [3, 2]],
      limits: { main: 11, p1: 5, p2: 2 },
    },
  ];
  if (typeof module !== 'undefined' && module.exports) module.exports = LEVELS;
  else root.LEVELS = LEVELS;
})(this);
