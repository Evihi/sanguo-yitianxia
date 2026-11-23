import levels from '../data/levels.json' with { type: 'json' };
import units from '../data/units.json' with { type: 'json' };
import enemies from '../data/enemies.json' with { type: 'json' };
import heroes from '../data/combatHeroes.json' with { type: 'json' };
import { castSkill, createCombat, resolveTurn, upgradeHero, type ClearBatch, type CombatState, type CombatEvent } from './combat';
import { createBoard, resolveSwap, type Board, type Cell, type Step, type Tile } from './match3';
import './battle.css';
import './combat-ui.css';
import './skill-effects.css';

const level = levels[0];
type BattleState = { board: Board; moves: number; score: number; ended: boolean; combat: CombatState };
const SAVE_KEY = 'sanguo-yitianxia-battle-v1';
const DEFAULT_TEAM: [string, string, string] = ['guan-yu', 'zhou-yu', 'lv-bu'];
const kinds = new Set(units.map((unit) => unit.id));
const validBoard = (value: unknown): value is Board => Array.isArray(value) && value.length === 7 && value.every((row) => Array.isArray(row) && row.length === 7 && row.every((tile) => tile && kinds.has(tile.kind)));
function loadState(): BattleState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const saved: Partial<BattleState> = JSON.parse(raw);
      if (validBoard(saved.board) && typeof saved.moves === 'number' && saved.moves >= 0 && saved.moves <= level.moves && typeof saved.score === 'number' && saved.score >= 0) {
        const combat = saved.combat && Array.isArray(saved.combat.team) && saved.combat.team.length === 3 && typeof saved.combat.hp === 'number' && typeof saved.combat.enemyHp === 'number'
          ? saved.combat : createCombat(DEFAULT_TEAM);
        return { board: saved.board, moves: saved.moves, score: saved.score, ended: Boolean(saved.combat && saved.ended), combat };
      }
    }
  } catch (error) { console.error('读取战斗存档失败', error); }
  return { board: createBoard(), moves: level.moves, score: 0, ended: false, combat: createCombat(DEFAULT_TEAM) };
}
let state = loadState();
const save = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (error) { console.error('保存战斗存档失败', error); } };
export function resetBattle(): void {
  localStorage.removeItem(SAVE_KEY);
  state = { board: createBoard(), moves: level.moves, score: 0, ended: false, combat: createCombat(DEFAULT_TEAM) };
}
export const getCombat = (): CombatState => state.combat;
export function setTeam(team: [string, string, string]): void {
  state = { board: createBoard(), moves: level.moves, score: 0, ended: false,
    combat: createCombat(team, state.combat.upgrades, state.combat.renown) };
  save();
}
export function trainHero(id: string, type: 'level' | 'stars'): boolean {
  const result = upgradeHero(state.combat, id, type);
  if (!result.used) return false;
  state.combat = result.state; save(); return true;
}
const label = (tile: Tile) => units.find((unit) => unit.id === tile.kind)!;
const coord = ([r, c]: Cell) => `${r}-${c}`;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function battleMarkup(factionName: string): string {
  const combat = state.combat, enemy = enemies[combat.enemyIndex] ?? enemies[enemies.length - 1];
  const main = heroes.find((entry) => entry.id === combat.team[0])!;
  return `<main class="battle-page"><div class="battle-heading"><div><span class="battle-kicker">${level.chapter} · ${factionName}</span><h1>${level.name}</h1><p>${level.description}</p></div><button class="battle-exit" data-view="journey">返回旅程</button></div>
    <div class="battle-layout"><section class="battle-panel"><div class="combat-hud"><div class="combat-enemy"><span class="combat-portrait enemy-portrait">${enemy.name[0]}</span><div><small id="enemy-rank">${enemy.type === 'boss' ? '章节 Boss' : enemy.type === 'elite' ? '精英敌将' : '普通敌兵'}</small><strong id="enemy-name">${enemy.name}</strong><div class="combat-health"><i id="enemy-health-fill" style="width:${Math.round(combat.enemyHp / enemy.hp * 100)}%"></i></div><small id="enemy-health">${combat.enemyHp} / ${enemy.hp}</small></div></div><div class="combat-player"><div><small>我方队伍</small><strong id="team-names">${combat.team.map((id) => heroes.find((entry) => entry.id === id)?.name).join(' · ')}</strong><div class="combat-health player-health"><i id="player-health-fill" style="width:${Math.round(combat.hp / combat.maxHp * 100)}%"></i></div><small id="player-health">${combat.hp} / ${combat.maxHp} · 护盾 ${combat.shield}</small></div><span class="combat-portrait player-portrait">${main.name[0]}</span></div></div><div class="battle-stats"><div><small>剩余步数</small><strong id="battle-moves">${state.moves}</strong></div><div><small>当前战功</small><strong id="battle-score">${state.score}</strong></div><div><small>连击数</small><strong id="battle-chain">0</strong></div></div><div id="combo-banner" class="combo-banner" aria-live="polite"></div><div id="battle-board" class="battle-board" role="grid" aria-label="七乘七三消棋盘"></div><div class="skill-bar"><div><strong>${main.name} · ${main.active.name}</strong><small id="skill-energy">能量 ${combat.energy} / ${main.active.cost}</small></div><button id="cast-skill" type="button" ${combat.energy < main.active.cost || combat.outcome !== 'ongoing' ? 'disabled' : ''}>释放主将技能</button></div><div id="battle-message" class="battle-message" aria-live="polite">消除兵种攻击敌人，完成连锁后敌人反击。</div></section>
    <aside class="battle-sidebar"><div class="battle-side-title">兵种图谱 <span>五军列阵</span></div><div class="unit-legend">${units.map((unit) => `<div><span style="--unit-color:${unit.color}">${unit.icon}</span>${unit.name}</div>`).join('')}</div><div class="battle-side-rule"><b>战场军令</b><p>四连得强化，五连得军令，L / T 组合得范围爆发。连续消除只消耗一次行动。</p></div><button id="battle-restart" class="battle-restart" type="button">重新开局</button></aside></div></main>`;
}

export function mountBattle(root: HTMLElement): void {
  const board = root.querySelector<HTMLElement>('#battle-board')!;
  const message = root.querySelector<HTMLElement>('#battle-message')!;
  const banner = root.querySelector<HTMLElement>('#combo-banner')!;
  let chosen: Cell | null = null;
  let pointerStart: Cell | null = null;
  let busy = false;
  const gameOver = () => state.ended || state.moves <= 0 || state.combat.outcome !== 'ongoing';
  const paint = (tiles: (Tile | null)[][]) => {
    board.innerHTML = tiles.map((row, r) => row.map((tile, c) => {
      if (!tile) return `<div class="battle-tile empty" data-cell="${r}-${c}" role="gridcell"></div>`;
      const unit = label(tile);
      return `<div class="battle-tile ${chosen && coord(chosen) === `${r}-${c}` ? 'chosen' : ''} ${tile.special ? `special ${tile.special}` : ''}" data-cell="${r}-${c}" role="gridcell" aria-label="${unit.name}${tile.special ? '特殊棋子' : ''}" style="--unit-color:${unit.color}"><span class="tile-icon">${unit.icon}</span><span class="tile-label">${unit.name}</span>${tile.special ? `<span class="special-mark">${tile.special === 'command' ? '令' : tile.special === 'burst' ? '爆' : '强'}</span>` : ''}</div>`;
    }).join('')).join('');
  };
  const updateStats = () => {
    if (!board.isConnected) return;
    root.querySelector('#battle-moves')!.textContent = String(state.moves);
    root.querySelector('#battle-score')!.textContent = String(state.score);
    const combat = state.combat, enemy = enemies[combat.enemyIndex] ?? enemies[enemies.length - 1];
    root.querySelector('#battle-chain')!.textContent = root.querySelector('#battle-chain')!.textContent ?? '0';
    root.querySelector('#enemy-rank')!.textContent = enemy.type === 'boss' ? '章节 Boss' : enemy.type === 'elite' ? '精英敌将' : '普通敌兵';
    root.querySelector('#enemy-name')!.textContent = enemy.name;
    root.querySelector('.enemy-portrait')!.textContent = enemy.name[0];
    root.querySelector('#enemy-health')!.textContent = `${Math.max(0, combat.enemyHp)} / ${enemy.hp}`;
    (root.querySelector<HTMLElement>('#enemy-health-fill')!).style.width = `${Math.max(0, Math.round(combat.enemyHp / enemy.hp * 100))}%`;
    root.querySelector('#player-health')!.textContent = `${combat.hp} / ${combat.maxHp} · 护盾 ${combat.shield}`;
    (root.querySelector<HTMLElement>('#player-health-fill')!).style.width = `${Math.round(combat.hp / combat.maxHp * 100)}%`;
    const main = heroes.find((entry) => entry.id === combat.team[0])!;
    root.querySelector('#skill-energy')!.textContent = `能量 ${combat.energy} / ${main.active.cost}`;
    (root.querySelector<HTMLButtonElement>('#cast-skill')!).disabled = combat.energy < main.active.cost || gameOver();
  };
  const animateCombat = async (events: CombatEvent[]) => {
    if (!board.isConnected) return;
    const skill = events.find((item) => item.type === 'skill');
    if (skill) {
      const portrait = root.querySelector<HTMLElement>('.player-portrait')!;
      portrait.classList.add('skill-cast');
      banner.textContent = skill.text;
      banner.classList.add('visible');
      await sleep(380);
      portrait.classList.remove('skill-cast'); banner.classList.remove('visible');
    }
    if (!board.isConnected) return;
    const damages = events.filter((item) => item.type === 'damage');
    if (damages.length) {
      const portrait = root.querySelector<HTMLElement>('.enemy-portrait')!;
      portrait.classList.add('combat-hit');
      banner.textContent = `-${damages.reduce((sum, item) => sum + item.amount, 0)}`;
      banner.classList.add('visible');
      await sleep(350);
      portrait.classList.remove('combat-hit'); banner.classList.remove('visible');
    }
    if (!board.isConnected) return;
    if (events.some((item) => item.type === 'counterattack')) {
      const portrait = root.querySelector<HTMLElement>('.player-portrait')!;
      portrait.classList.add('combat-hit'); await sleep(260); portrait.classList.remove('combat-hit');
    }
    message.textContent = events.slice(-2).map((item) => item.text).join('；') || message.textContent;
  };
  const splash = (cells: Cell[], special: boolean) => {
    if (special) board.classList.add('battle-shake');
    for (const pos of cells.slice(0, 14)) {
      const tile = board.querySelector<HTMLElement>(`[data-cell="${coord(pos)}"]`);
      if (!tile) continue;
      tile.classList.add('vanishing');
      const spot = document.createElement('i');
      spot.className = 'ink-spot';
      spot.style.left = `${tile.offsetLeft + tile.offsetWidth / 2}px`;
      spot.style.top = `${tile.offsetTop + tile.offsetHeight / 2}px`;
      board.append(spot);
      setTimeout(() => spot.remove(), 520);
    }
    setTimeout(() => board.classList.remove('battle-shake'), 400);
  };
  const showStep = async (step: Step) => {
    if (!board.isConnected) return;
    if (step.type === 'clear') {
      if (step.chain > 1) { banner.textContent = `${step.chain} 连击！`; banner.classList.add('visible'); }
      splash(step.cells, step.special);
      await sleep(340);
      paint(step.board);
      return;
    }
    paint(step.board);
    if (step.type === 'swap' || step.type === 'revert') {
      step.cells.forEach((pos) => board.querySelector(`[data-cell="${coord(pos)}"]`)?.classList.add('swapping'));
      await sleep(210);
    } else if (step.type === 'fall') {
      board.querySelectorAll('.battle-tile:not(.empty)').forEach((tile) => tile.classList.add('falling'));
      await sleep(300);
    } else if (step.type === 'shuffle') {
      message.textContent = '战场无可行之棋，已重新布阵。';
      board.classList.add('battle-shake'); await sleep(400); board.classList.remove('battle-shake');
    }
  };
  const play = async (a: Cell, b: Cell) => {
    if (busy || gameOver()) return;
    busy = true; chosen = null;
    try {
      const result = resolveSwap(state.board, a, b);
      const clears: ClearBatch[] = [];
      let previous: Board = state.board;
      for (const step of result.steps) {
        if (step.type === 'clear') {
          const counts = new Map<string, number>();
          step.cells.forEach(([r, c]) => counts.set(previous[r][c].kind, (counts.get(previous[r][c].kind) ?? 0) + 1));
          counts.forEach((count, kind) => clears.push({ kind: kind as ClearBatch['kind'], count, chain: step.chain }));
        } else if (step.type === 'swap' || step.type === 'fall' || step.type === 'shuffle' || step.type === 'revert') previous = step.board as Board;
      }
      for (const step of result.steps) await showStep(step);
      state.board = result.board;
      if (result.valid) {
        state.moves -= 1; state.score += result.score;
        const combatResult = resolveTurn(state.combat, clears, state.moves);
        state.combat = combatResult.state;
        root.querySelector('#battle-chain')!.textContent = String(result.chainCount);
        await animateCombat(combatResult.events);
        state.ended = state.combat.outcome !== 'ongoing';
        if (state.ended) message.textContent = state.combat.outcome === 'victory' ? `胜利！虎牢关敌军已全部击败。${state.score >= level.targetScore ? '战功高评价达成！' : ''}` : '战斗失败，可重新开局挑战。';
        save();
      } else message.textContent = '这一步没有形成消除，棋子已复位，步数不变。';
      paint(state.board); updateStats();
    } catch (error) {
      console.error('棋盘操作失败', error);
      message.textContent = '操作未完成，请重试。';
      paint(state.board);
    } finally {
      busy = false; banner.classList.remove('visible');
    }
  };
  const pickCell = (event: PointerEvent): Cell | null => {
    const rect = board.getBoundingClientRect();
    const c = Math.floor((event.clientX - rect.left) / (rect.width / 7));
    const r = Math.floor((event.clientY - rect.top) / (rect.height / 7));
    return r >= 0 && r < 7 && c >= 0 && c < 7 ? [r, c] : null;
  };
  board.addEventListener('pointerdown', (event) => {
    if (busy || gameOver()) return;
    pointerStart = pickCell(event);
    board.setPointerCapture(event.pointerId);
  });
  board.addEventListener('pointerup', (event) => {
    if (busy || gameOver() || !pointerStart) return;
    const end = pickCell(event), start = pointerStart;
    pointerStart = null;
    if (!end) return;
    if (coord(start) !== coord(end)) { void play(start, end); return; }
    if (chosen && Math.abs(chosen[0] - end[0]) + Math.abs(chosen[1] - end[1]) === 1) { void play(chosen, end); return; }
    chosen = end; paint(state.board);
  });
  root.querySelector('#battle-restart')!.addEventListener('click', () => {
    if (busy || !window.confirm('确定重新开始本关吗？当前战功将清零。')) return;
    state = { board: createBoard(), moves: level.moves, score: 0, ended: false,
      combat: createCombat(state.combat.team, state.combat.upgrades, state.combat.renown) };
    chosen = null; save(); paint(state.board); updateStats();
    message.textContent = '新战局已开始。';
  });
  root.querySelector('#cast-skill')!.addEventListener('click', async () => {
    if (busy || gameOver()) return;
    const result = castSkill(state.combat);
    if (!result.used) return;
    busy = true;
    try {
      state.combat = result.state;
      await animateCombat(result.events);
      state.ended = state.combat.outcome !== 'ongoing';
      if (state.ended) message.textContent = `胜利！虎牢关敌军已全部击败。${state.score >= level.targetScore ? '战功高评价达成！' : ''}`;
      updateStats(); save();
    } finally { busy = false; }
  });
  paint(state.board);
  if (gameOver()) message.textContent = state.combat.outcome === 'victory' ? '本关已获胜，可重新开局。' : '战斗已结束，可重新开局。';
}
