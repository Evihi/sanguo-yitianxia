import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoard, ensurePlayable, findMatches, hasValidMove, resolveSwap, type Board, type Kind } from '../src/game/match3.ts';

const kinds: Kind[] = ['infantry', 'cavalry', 'archer', 'spear', 'shield'];
const base = (): Board => Array.from({ length: 7 }, (_, row) =>
  Array.from({ length: 7 }, (_, col) => ({ kind: kinds[(row + col) % 5] })));
const put = (board: Board, row: number, col: number, kind: Kind) => { board[row][col] = { kind }; };
const swapBoard = () => {
  const board = base();
  put(board, 0, 0, 'infantry'); put(board, 0, 1, 'infantry');
  put(board, 0, 2, 'cavalry'); put(board, 1, 2, 'infantry');
  return board;
};
const cycleRandom = () => { let n = 0; return () => ((n++ * 3) % 5 + .1) / 5; };

test('horizontal and vertical groups of three are detected', () => {
  const horizontal = base();
  [0, 1, 2].forEach((col) => put(horizontal, 3, col, 'shield'));
  assert.ok(findMatches(horizontal).some((group) => group.cells.some(([r, c]) => r === 3 && c === 0) && group.cells.length >= 3));
  const vertical = base();
  [0, 1, 2].forEach((row) => put(vertical, row, 5, 'spear'));
  assert.ok(findMatches(vertical).some((group) => group.cells.some(([r, c]) => r === 0 && c === 5) && group.cells.length >= 3));
});

test('four and five in a line classify their special rewards', () => {
  const four = base();
  [0, 1, 2, 3].forEach((col) => put(four, 3, col, 'shield'));
  assert.ok(findMatches(four).some((group) => group.special === 'line-row'));
  const five = base();
  [0, 1, 2, 3, 4].forEach((row) => put(five, row, 6, 'archer'));
  assert.ok(findMatches(five).some((group) => group.special === 'command'));
});

test('L and T intersections create a range burst', () => {
  const l = base();
  [[1, 2], [2, 2], [3, 2], [3, 3], [3, 4]].forEach(([r, c]) => put(l, r, c, 'shield'));
  assert.ok(findMatches(l).some((group) => group.special === 'burst'));
  const t = base();
  [[1, 2], [1, 3], [1, 4], [0, 3], [2, 3]].forEach(([r, c]) => put(t, r, c, 'shield'));
  assert.ok(findMatches(t).some((group) => group.special === 'burst'));
});

test('generated board has no initial match and at least one valid swap', () => {
  const board = createBoard(cycleRandom());
  assert.equal(findMatches(board).length, 0);
  assert.equal(hasValidMove(board), true);
});

test('valid swap spends one move and resolves by falling and refilling', () => {
  const result = resolveSwap(swapBoard(), [0, 2], [1, 2], cycleRandom());
  assert.equal(result.valid, true);
  assert.equal(result.movesUsed, 1);
  assert.ok(result.steps.some((step) => step.type === 'clear'));
  assert.ok(result.steps.some((step) => step.type === 'fall'));
  assert.equal(result.board.flat().length, 49);
  assert.equal(findMatches(result.board).length, 0);
});

test('invalid and diagonal swaps restore board and spend no move', () => {
  const board = swapBoard();
  const before = JSON.stringify(board);
  for (const [a, b] of [[[5, 5], [5, 6]], [[0, 0], [1, 1]]] as [number, number][][]) {
    const result = resolveSwap(board, a as [number, number], b as [number, number], cycleRandom());
    assert.equal(result.valid, false);
    assert.equal(result.movesUsed, 0);
    assert.equal(JSON.stringify(result.board), before);
  }
});

test('newly formed four match leaves a line special, five match leaves a command', () => {
  const four = swapBoard(); put(four, 0, 3, 'infantry');
  const r4 = resolveSwap(four, [0, 2], [1, 2], cycleRandom());
  assert.ok(r4.board.flat().some((tile) => tile.special === 'line-row'));
  const five = swapBoard(); put(five, 0, 3, 'infantry'); put(five, 0, 4, 'infantry');
  const r5 = resolveSwap(five, [0, 2], [1, 2], cycleRandom());
  assert.ok(r5.board.flat().some((tile) => tile.special === 'command'));
});

test('special tiles trigger on swap and two specials combine', () => {
  const board = base();
  board[0][0] = { kind: 'infantry', special: 'line-row' };
  board[0][1] = { kind: 'cavalry', special: 'burst' };
  const result = resolveSwap(board, [0, 0], [0, 1], cycleRandom());
  assert.equal(result.valid, true);
  assert.ok(result.steps.some((step) => step.type === 'clear' && step.cells.length >= 9));
});

test('a line special swapped with a normal tile clears its entire row', () => {
  const board = base();
  board[3][3] = { kind: 'infantry', special: 'line-row' };
  const result = resolveSwap(board, [3, 3], [3, 4], cycleRandom());
  assert.equal(result.valid, true);
  assert.ok(result.steps.some((step) => step.type === 'clear' && [0, 1, 2, 3, 4, 5, 6].every((c) => step.cells.some(([r, col]) => r === 3 && col === c))));
});

test('refill can create a second chain without spending another move', () => {
  let n = 0;
  const random = () => n++ < 3 ? .01 : ((n * 2) % 5 + .1) / 5;
  const result = resolveSwap(swapBoard(), [0, 2], [1, 2], random);
  assert.ok(result.chainCount >= 2);
  assert.equal(result.movesUsed, 1);
});

test('board with no valid move is rearranged to a playable match-free board', () => {
  const board = base();
  assert.equal(hasValidMove(board), false);
  const playable = ensurePlayable(board, cycleRandom());
  assert.equal(findMatches(playable).length, 0);
  assert.equal(hasValidMove(playable), true);
});

test('out-of-range swaps leave board untouched and do not spend a move', () => {
  const board = createBoard(cycleRandom());
  for (const [a, b] of [[[-1, 0], [0, 0]], [[6, 6], [7, 6]], [[0, 0], [0, 2]]] as [[number, number], [number, number]][]) {
    const result = resolveSwap(board, a, b, cycleRandom());
    assert.equal(result.valid, false);
    assert.equal(result.movesUsed, 0);
    assert.deepEqual(result.board, board);
  }
});

test('two command tiles resolve each board cell once and refill all 49 cells', () => {
  const board = base();
  board[0][0] = { kind: 'infantry', special: 'command' };
  board[0][1] = { kind: 'cavalry', special: 'command' };
  const result = resolveSwap(board, [0, 0], [0, 1], cycleRandom());
  const firstClear = result.steps.find((step) => step.type === 'clear');
  assert.equal(firstClear?.cells.length, 49);
  assert.equal(new Set(firstClear.cells.map(([r, c]) => `${r}-${c}`)).size, 49);
  assert.equal(result.board.flat().length, 49);
  assert.ok(result.board.flat().every((tile) => kinds.includes(tile.kind)));
  assert.equal(result.movesUsed, 1);
});
