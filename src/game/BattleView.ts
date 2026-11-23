import levels from '../data/levels.json' with { type: 'json' };
import units from '../data/units.json' with { type: 'json' };
import { createBoard, resolveSwap, type Board, type Cell, type Step, type Tile } from './match3';
import './battle.css';

const level = levels[0];
type BattleState = { board: Board; moves: number; score: number; ended: boolean };
const SAVE_KEY = 'sanguo-yitianxia-battle-v1';
const kinds = new Set(units.map((unit) => unit.id));
const validBoard = (value: unknown): value is Board => Array.isArray(value) && value.length === 7 && value.every((row) => Array.isArray(row) && row.length === 7 && row.every((tile) => tile && kinds.has(tile.kind)));
function loadState(): BattleState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const saved: Partial<BattleState> = JSON.parse(raw);
      if (validBoard(saved.board) && typeof saved.moves === 'number' && saved.moves >= 0 && saved.moves <= level.moves && typeof saved.score === 'number' && saved.score >= 0) {
        return { board: saved.board, moves: saved.moves, score: saved.score, ended: Boolean(saved.ended) };
      }
    }
  } catch (error) { console.error('读取战斗存档失败', error); }
  return { board: createBoard(), moves: level.moves, score: 0, ended: false };
}
let state = loadState();
const save = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (error) { console.error('保存战斗存档失败', error); } };
export function resetBattle(): void {
  localStorage.removeItem(SAVE_KEY);
  state = { board: createBoard(), moves: level.moves, score: 0, ended: false };
}
const label = (tile: Tile) => units.find((unit) => unit.id === tile.kind)!;
const coord = ([r, c]: Cell) => `${r}-${c}`;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function battleMarkup(factionName: string): string {
  return `<main class="battle-page"><div class="battle-heading"><div><span class="battle-kicker">${level.chapter} · ${factionName}</span><h1>${level.name}</h1><p>${level.description}</p></div><button class="battle-exit" data-view="journey">返回旅程</button></div>
    <div class="battle-layout"><section class="battle-panel"><div class="battle-stats"><div><small>剩余步数</small><strong id="battle-moves">${state.moves}</strong></div><div><small>当前战功</small><strong id="battle-score">${state.score}</strong></div><div><small>目标战功</small><strong>${level.targetScore}</strong></div></div><div id="combo-banner" class="combo-banner" aria-live="polite"></div><div id="battle-board" class="battle-board" role="grid" aria-label="七乘七三消棋盘"></div><div id="battle-message" class="battle-message" aria-live="polite">点击相邻棋子交换，或用鼠标与手指拖动棋子。</div></section>
    <aside class="battle-sidebar"><div class="battle-side-title">兵种图谱 <span>五军列阵</span></div><div class="unit-legend">${units.map((unit) => `<div><span style="--unit-color:${unit.color}">${unit.icon}</span>${unit.name}</div>`).join('')}</div><div class="battle-side-rule"><b>战场军令</b><p>四连得强化，五连得军令，L / T 组合得范围爆发。连续消除只消耗一次行动。</p></div><button id="battle-restart" class="battle-restart" type="button">重新开局</button></aside></div></main>`;
}

export function mountBattle(root: HTMLElement): void {
  const board = root.querySelector<HTMLElement>('#battle-board')!;
  const message = root.querySelector<HTMLElement>('#battle-message')!;
  const banner = root.querySelector<HTMLElement>('#combo-banner')!;
  let chosen: Cell | null = null;
  let pointerStart: Cell | null = null;
  let busy = false;
  const gameOver = () => state.ended || state.moves <= 0;
  const paint = (tiles: (Tile | null)[][]) => {
    board.innerHTML = tiles.map((row, r) => row.map((tile, c) => {
      if (!tile) return `<div class="battle-tile empty" data-cell="${r}-${c}" role="gridcell"></div>`;
      const unit = label(tile);
      return `<div class="battle-tile ${chosen && coord(chosen) === `${r}-${c}` ? 'chosen' : ''} ${tile.special ? `special ${tile.special}` : ''}" data-cell="${r}-${c}" role="gridcell" aria-label="${unit.name}${tile.special ? '特殊棋子' : ''}" style="--unit-color:${unit.color}"><span class="tile-icon">${unit.icon}</span><span class="tile-label">${unit.name}</span>${tile.special ? `<span class="special-mark">${tile.special === 'command' ? '令' : tile.special === 'burst' ? '爆' : '强'}</span>` : ''}</div>`;
    }).join('')).join('');
  };
  const updateStats = () => {
    root.querySelector('#battle-moves')!.textContent = String(state.moves);
    root.querySelector('#battle-score')!.textContent = String(state.score);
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
    if (!root.isConnected) return;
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
      for (const step of result.steps) await showStep(step);
      state.board = result.board;
      if (result.valid) {
        state.moves -= 1; state.score += result.score;
        message.textContent = result.chainCount > 1 ? `${result.chainCount} 连击！获得 ${result.score} 战功。` : `获得 ${result.score} 战功。`;
        if (state.score >= level.targetScore) { state.ended = true; message.textContent = '胜利！已达到战功目标。可重新开局继续挑战。'; }
        else if (state.moves === 0) { state.ended = true; message.textContent = '行动次数已用尽。本局结束，可重新开局。'; }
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
    state = { board: createBoard(), moves: level.moves, score: 0, ended: false };
    chosen = null; save(); paint(state.board); updateStats();
    message.textContent = '新战局已开始。';
  });
  paint(state.board);
  if (gameOver()) message.textContent = state.score >= level.targetScore ? '本关已获胜，可重新开局。' : '行动次数已用尽，可重新开局。';
}
