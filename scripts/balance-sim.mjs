import levels from '../src/data/levels.json' with { type: 'json' };
import heroes from '../src/data/combatHeroes.json' with { type: 'json' };
import { createBoard, ensurePlayable, findMatches, resolveSwap } from '../src/game/match3.ts';
import { castSkill, createCombat, resolveTurn } from '../src/game/combat.ts';

const teams = [
  ['guan-yu', 'zhou-yu', 'lv-bu'],
  ['liu-bei', 'sun-quan', 'dong-zhuo'],
  ['sun-shangxiang', 'zhang-fei', 'zhao-yun'],
  ['cao-cao', 'xiahou-dun', 'zhang-liao']
];
const seedRandom = (seed) => {
  let state = seed >>> 0;
  return () => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296);
};
const choices = (board) => {
  const result = [];
  for (let row = 0; row < 7; row++) for (let col = 0; col < 7; col++) for (const [r, c] of [[row + 1, col], [row, col + 1]]) {
    if (r >= 7 || c >= 7) continue;
    const copy = board.map((line) => line.map((tile) => ({ ...tile })));
    [copy[row][col], copy[r][c]] = [copy[r][c], copy[row][col]];
    if (board[row][col].special || board[r][c].special || findMatches(copy).some((group) => group.cells.some(([gr, gc]) => (gr === row && gc === col) || (gr === r && gc === c)))) result.push([[row, col], [r, c]]);
  }
  return result;
};
function simulate(level, team, seed, mechanic = true) {
  const random = seedRandom(seed);
  let board = createBoard(random), moves = level.moves, score = 0;
  let combat = createCombat(team, {}, 0, { enemyIds: level.enemies, objective: level.objective, mechanic: mechanic && level.mechanic || undefined });
  while (moves > 0 && combat.outcome === 'ongoing') {
    const main = heroes.find((hero) => hero.id === team[0]);
    if (combat.energy >= main.active.cost) combat = castSkill(combat).state;
    if (combat.outcome !== 'ongoing') break;
    const available = choices(board);
    if (!available.length) { board = ensurePlayable(board, random); continue; }
    const [a, b] = available[Math.floor(random() * available.length)];
    const result = resolveSwap(board, a, b, random);
    if (!result.valid) throw new Error(`Invalid simulated move: ${level.id}`);
    const clears = [];
    let previous = board;
    for (const step of result.steps) {
      if (step.type === 'clear') {
        const counts = new Map();
        step.cells.forEach(([r, c]) => counts.set(previous[r][c].kind, (counts.get(previous[r][c].kind) ?? 0) + 1));
        counts.forEach((count, kind) => clears.push({ kind, count, chain: step.chain }));
      } else if (['swap', 'fall', 'shuffle', 'revert'].includes(step.type)) previous = step.board;
    }
    moves--; score += result.score; board = result.board;
    combat = resolveTurn(combat, clears, moves).state;
  }
  return { win: combat.outcome === 'victory', movesLeft: moves, hp: combat.hp, score };
}
const seedCount = Number(process.argv[2] ?? 8);
if (!Number.isInteger(seedCount) || seedCount < 1 || seedCount > 100) throw new Error('Seeds must be 1..100');
const report = [];
for (const level of levels) for (const team of teams) {
  const runs = Array.from({ length: seedCount }, (_, index) => simulate(level, team, 20261126 + index * 7919));
  report.push({ level: level.id, main: team[0], wins: runs.filter((run) => run.win).length, games: runs.length, averageMovesLeft: Math.round(runs.reduce((sum, run) => sum + run.movesLeft, 0) / runs.length * 10) / 10, averageScore: Math.round(runs.reduce((sum, run) => sum + run.score, 0) / runs.length), threeStars: runs.filter((run) => run.win && run.movesLeft >= level.stars.threeMoves && run.score >= level.stars.threeScore).length });
}
const guandu = levels.find((level) => level.id === 'wei-guandu');
const before = Array.from({ length: seedCount }, (_, index) => simulate(guandu, teams[0], 20261126 + index * 7919, false));
console.log(JSON.stringify({ seedCount, report, guanduWithoutSupply: { wins: before.filter((run) => run.win).length, games: before.length, averageMovesLeft: Math.round(before.reduce((sum, run) => sum + run.movesLeft, 0) / before.length * 10) / 10 } }, null, 2));
