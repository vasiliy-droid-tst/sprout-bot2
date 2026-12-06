// Reference solutions, one per level, used only by the test.
const s = str => (str ? str.split(' ') : []);
module.exports = [
  { main: s('F F F W') },
  { main: s('F F R F F W') },
  { main: s('J J J W') },
  { main: s('F F W F F W') },
  { main: s('J J F W J J F W') },
  { main: s('P1 P1 P1 P1'), p1: s('F W F') },
  { main: s('P1 P1 P1'), p1: s('F F F W R') },
  { main: s('P1 P1 J W'), p1: s('J J') },
  { main: s('P1 R F F R P1 L F F L P1'), p1: s('F F F W') },
  { main: s('P1'), p1: s('F W P1') },
  { main: s('P1'), p1: s('J W J P1') },
  { main: s('J J W R J J W') },
  { main: s('P1 P1 P1 P1'), p1: s('R F W P2 F F'), p2: s('R R F R') },
  { main: s('P1 P1 P1 P2 W R P2 W'), p1: s('P2 P2 W R'), p2: s('F F') },
  { main: s('P1'), p1: s('J W P1') },
  { main: s('P1'), p1: s('F R F W L P1') },
  { main: s('P1 P1 P1 R P1'), p1: s('J J W') },
  { main: s('P1'), p1: s('P2 W R P1'), p2: s('F F F F') },
  { main: s('P1 P1 W'), p1: s('J J W J') },
  { main: s('P1 P1 P1 F F R J P2 P2'), p1: s('F F F F W R'), p2: s('F W') },
];
