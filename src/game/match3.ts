export type Kind = 'infantry' | 'cavalry' | 'archer' | 'spear' | 'shield';
export type Special = 'line-row' | 'line-col' | 'command' | 'burst';
export interface Tile { kind: Kind; special?: Special }
export type Board = Tile[][];
export type Cell = [number, number];
export interface MatchGroup { cells: Cell[]; special?: Special; anchor: Cell }
export interface Step { type: 'swap' | 'revert' | 'clear' | 'fall' | 'shuffle'; board: (Tile | null)[][]; cells: Cell[]; chain: number; special: boolean }
export interface MoveResult { valid: boolean; board: Board; movesUsed: number; chainCount: number; score: number; steps: Step[] }

export const KINDS: Kind[] = ['infantry', 'cavalry', 'archer', 'spear', 'shield'];
const SIZE = 7;
const key = ([r, c]: Cell) => `${r},${c}`;
const cell = (value: string): Cell => value.split(',').map(Number) as Cell;
const inside = ([r, c]: Cell) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;
const clone = (board: Board): Board => board.map((row) => row.map((tile) => ({ ...tile })));
const pick = (random: () => number): Kind => KINDS[Math.min(4, Math.max(0, Math.floor(random() * 5)))];
const swapped = (board: Board, a: Cell, b: Cell): Board => {
  const next = clone(board);
  [next[a[0]][a[1]], next[b[0]][b[1]]] = [next[b[0]][b[1]], next[a[0]][a[1]]];
  return next;
};
const adjacent = (a: Cell, b: Cell) => inside(a) && inside(b) && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;

export function findMatches(board: Board): MatchGroup[] {
  const runs: { cells: Cell[]; direction: 'row' | 'col' }[] = [];
  for (let axis = 0; axis < 2; axis++) for (let fixed = 0; fixed < SIZE; fixed++) {
    let start = 0;
    for (let i = 1; i <= SIZE; i++) {
      const at = (n: number): Cell => axis === 0 ? [fixed, n] : [n, fixed];
      const same = i < SIZE && board[at(i)[0]][at(i)[1]].kind === board[at(start)[0]][at(start)[1]].kind;
      if (same) continue;
      if (i - start >= 3) runs.push({ cells: Array.from({ length: i - start }, (_, n) => at(start + n)), direction: axis === 0 ? 'row' : 'col' });
      start = i;
    }
  }
  const groups: { keys: Set<string>; runs: typeof runs }[] = [];
  for (const run of runs) {
    const keys = new Set(run.cells.map(key));
    const touching = groups.filter((group) => [...keys].some((value) => group.keys.has(value)));
    const merged = { keys, runs: [run] };
    for (const group of touching) { group.keys.forEach((value) => merged.keys.add(value)); merged.runs.push(...group.runs); groups.splice(groups.indexOf(group), 1); }
    groups.push(merged);
  }
  return groups.map((group) => {
    const directions = new Set(group.runs.map((run) => run.direction));
    const five = group.runs.find((run) => run.cells.length >= 5);
    const four = group.runs.find((run) => run.cells.length >= 4);
    const special: Special | undefined = five ? 'command' : directions.size === 2 ? 'burst' : four ? (four.direction === 'row' ? 'line-row' : 'line-col') : undefined;
    const intersection = [...group.keys].find((value) => group.runs.every((run) => run.cells.some((pos) => key(pos) === value)));
    return { cells: [...group.keys].map(cell), special, anchor: intersection ? cell(intersection) : (five ?? four ?? group.runs[0]).cells[Math.floor((five ?? four ?? group.runs[0]).cells.length / 2)] };
  });
}

export function hasValidMove(board: Board): boolean {
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) for (const b of [[r + 1, c], [r, c + 1]] as Cell[]) {
    if (!inside(b)) continue;
    if (board[r][c].special || board[b[0]][b[1]].special || findMatches(swapped(board, [r, c], b)).length) return true;
  }
  return false;
}

export function createBoard(random: () => number = Math.random): Board {
  for (let attempt = 0; attempt < 30; attempt++) {
    const board: Board = [];
    for (let r = 0; r < SIZE; r++) {
      board[r] = [];
      for (let c = 0; c < SIZE; c++) {
        const candidates = KINDS.filter((kind) => !(c >= 2 && board[r][c - 1].kind === kind && board[r][c - 2].kind === kind) && !(r >= 2 && board[r - 1][c].kind === kind && board[r - 2][c].kind === kind));
        board[r][c] = { kind: candidates[(Math.floor(random() * candidates.length) + attempt) % candidates.length] };
      }
    }
    if (hasValidMove(board)) return board;
  }
  // A constant or pathological random source must still produce a playable opening.
  const fallback: Board = Array.from({ length: SIZE }, (_, r) => Array.from({ length: SIZE }, (_, c) => ({ kind: KINDS[(r + c) % 5] })));
  fallback[0][1] = { kind: 'infantry' };
  fallback[0][2] = { kind: 'cavalry' };
  fallback[1][2] = { kind: 'infantry' };
  if (!findMatches(fallback).length && hasValidMove(fallback)) return fallback;
  throw new Error('Unable to generate a playable board');
}

export function ensurePlayable(board: Board, random: () => number = Math.random): Board {
  if (findMatches(board).length === 0 && hasValidMove(board)) return board;
  const tiles = clone(board).flat();
  for (let attempt = 0; attempt < 300; attempt++) {
    const pool = [...tiles];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = (Math.floor(random() * (i + 1)) + attempt) % (i + 1);
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const next = Array.from({ length: SIZE }, (_, r) => pool.slice(r * SIZE, r * SIZE + SIZE));
    if (!findMatches(next).length && hasValidMove(next)) return next;
  }
  return createBoard(random);
}

function specialCells(board: Board, pos: Cell, special: Special, partner?: Tile): Cell[] {
  const [r, c] = pos;
  if (special === 'line-row') return Array.from({ length: SIZE }, (_, n) => [r, n]);
  if (special === 'line-col') return Array.from({ length: SIZE }, (_, n) => [n, c]);
  if (special === 'burst') return Array.from({ length: 9 }, (_, n) => [r + Math.floor(n / 3) - 1, c + n % 3 - 1] as Cell).filter(inside);
  const counts = new Map<Kind, number>();
  board.flat().forEach((tile) => counts.set(tile.kind, (counts.get(tile.kind) ?? 0) + 1));
  const target = partner?.kind ?? [...counts].sort((a, b) => b[1] - a[1])[0][0];
  return board.flatMap((row, rowIndex) => row.flatMap((tile, colIndex) => tile.kind === target ? [[rowIndex, colIndex] as Cell] : []));
}

export function resolveSwap(board: Board, a: Cell, b: Cell, random: () => number = Math.random): MoveResult {
  const original = clone(board);
  if (!adjacent(a, b)) return { valid: false, board: original, movesUsed: 0, chainCount: 0, score: 0, steps: [] };
  let current = swapped(original, a, b);
  const steps: Step[] = [{ type: 'swap', board: clone(current), cells: [a, b], chain: 0, special: false }];
  const first = current[a[0]][a[1]], second = current[b[0]][b[1]];
  const activated = first.special || second.special;
  if (!activated && !findMatches(current).some((group) => group.cells.some((pos) => key(pos) === key(a) || key(pos) === key(b)))) {
    steps.push({ type: 'revert', board: original, cells: [a, b], chain: 0, special: false });
    return { valid: false, board: original, movesUsed: 0, chainCount: 0, score: 0, steps };
  }
  let chainCount = 0, score = 0;
  let triggers: { pos: Cell; partner?: Tile }[] = [];
  if (activated) triggers = [[a, first, second], [b, second, first]].filter(([, tile]) => (tile as Tile).special).map(([pos, , partner]) => ({ pos: pos as Cell, partner: partner as Tile }));
  for (let round = 0; round < 100; round++) {
    const matches = findMatches(current);
    if (!matches.length && !triggers.length) break;
    chainCount++;
    const cleared = new Set<string>();
    const rewards = new Map<string, Special>();
    const queue = [...triggers];
    const triggered = new Set<string>();
    let specialEffect = triggers.length > 0;
    for (const group of matches) {
      group.cells.forEach((pos) => cleared.add(key(pos)));
      if (group.special) {
        const anchor = group.cells.find((pos) => key(pos) === key(b)) ?? group.anchor;
        rewards.set(key(anchor), group.special);
      }
    }
    if (triggers.length === 2 && triggers.every(({ pos }) => current[pos[0]][pos[1]].special === 'command')) {
      current.forEach((row, r) => row.forEach((_, c) => cleared.add(key([r, c]))));
      specialEffect = true;
    }
    for (const value of [...cleared]) {
      const pos = cell(value);
      if (current[pos[0]][pos[1]].special && !rewards.has(value)) queue.push({ pos });
    }
    while (queue.length) {
      const { pos, partner } = queue.shift()!;
      const id = key(pos);
      if (triggered.has(id)) continue;
      const special = current[pos[0]][pos[1]].special;
      if (!special) continue;
      triggered.add(id); specialEffect = true;
      cleared.add(id); rewards.delete(id);
      for (const affected of specialCells(current, pos, special, partner)) {
        const affectedKey = key(affected);
        if (!cleared.has(affectedKey) && current[affected[0]][affected[1]].special) queue.push({ pos: affected });
        cleared.add(affectedKey);
      }
    }
    for (const [id] of rewards) if (!triggered.has(id)) cleared.delete(id);
    const clearCells = [...cleared].map(cell);
    const empty: (Tile | null)[][] = current.map((row) => row.map((tile) => ({ ...tile })));
    clearCells.forEach(([r, c]) => { empty[r][c] = null; });
    for (const [id, special] of rewards) { const [r, c] = cell(id); empty[r][c] = { ...current[r][c], special }; }
    score += clearCells.length * 10 * chainCount;
    steps.push({ type: 'clear', board: empty.map((row) => [...row]), cells: clearCells, chain: chainCount, special: specialEffect });
    for (let c = 0; c < SIZE; c++) {
      const remaining = Array.from({ length: SIZE }, (_, r) => empty[r][c]).filter((tile): tile is Tile => tile !== null);
      for (let r = SIZE - 1; r >= 0; r--) empty[r][c] = remaining.pop() ?? { kind: pick(random) };
    }
    current = empty as Board;
    steps.push({ type: 'fall', board: clone(current), cells: clearCells, chain: chainCount, special: false });
    triggers = [];
  }
  if (findMatches(current).length) throw new Error('Cascade limit exceeded');
  if (!hasValidMove(current)) {
    current = ensurePlayable(current, random);
    steps.push({ type: 'shuffle', board: clone(current), cells: [], chain: chainCount, special: false });
  }
  return { valid: true, board: current, movesUsed: 1, chainCount, score, steps };
}
