import units from '../data/units.json' with { type: 'json' };
import heroes from '../data/combatHeroes.json' with { type: 'json' };
import { castSkill, createCombat, getEnemy, resolveTurn, upgradeHero, applyEarnedStar, type ClearBatch, type CombatState, type CombatEvent, type BattleObjective } from './combat';
import { createBoard, resolveSwap, type Board, type Cell, type Step, type Tile } from './match3';
import { createProgressStore } from '../state/progress';
import { createCampaignStore, firstLevel, isUnlocked, levelById, type Level } from '../state/campaign';
import { enemyPortraitMarkup, portraitMarkup } from './art';
import { playSfx, startMusic, stopMusic } from './audio';
import './battle.css';
import './combat-ui.css';
import './skill-effects.css';

type BattleState = { levelId: string; board: Board; moves: number; score: number; ended: boolean; rewarded: boolean; combat: CombatState };
const SAVE_KEY = 'sanguo-yitianxia-battle-v1';
const campaign = createCampaignStore(localStorage);
const progress = createProgressStore(localStorage);
const initialLevel = () => firstLevel(progress.load().factionId ?? 'wei');
const scenarioOf = (level: Level) => ({ enemyIds: level.enemies, objective: level.objective as BattleObjective });
const newBattle = (level: Level, team: [string, string, string], upgrades: CombatState['upgrades'], renown: number): BattleState => ({
  levelId: level.id, board: createBoard(), moves: level.moves, score: 0, ended: false, rewarded: false,
  combat: createCombat(team, upgrades, renown, scenarioOf(level))
});
const kinds = new Set(units.map((unit) => unit.id));
const validBoard = (value: unknown): value is Board => Array.isArray(value) && value.length === 7 && value.every((row) => Array.isArray(row) && row.length === 7 && row.every((tile) => tile && kinds.has(tile.kind)));
function loadState(): BattleState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const saved: Partial<BattleState> = JSON.parse(raw);
      const oldCombat = saved.combat && Array.isArray(saved.combat.team) && saved.combat.team.length === 3 && typeof saved.combat.hp === 'number' && typeof saved.combat.enemyHp === 'number' ? saved.combat : undefined;
      if (oldCombat) campaign.migrateLegacy(oldCombat.team, oldCombat.upgrades ?? {});
      if (!saved.levelId && oldCombat && validBoard(saved.board) && typeof saved.moves === 'number' && saved.moves >= 0 && saved.moves <= 20 && typeof saved.score === 'number' && saved.score >= 0) {
        return { levelId: 'opening', board: saved.board, moves: saved.moves, score: saved.score, ended: Boolean(saved.ended), rewarded: false, combat: oldCombat };
      }
      const level = saved.levelId ? levelById(saved.levelId) : undefined;
      if (level && oldCombat && validBoard(saved.board) && typeof saved.moves === 'number' && saved.moves >= 0 && saved.moves <= level.moves && typeof saved.score === 'number' && saved.score >= 0 && oldCombat.enemyIds?.join() === level.enemies.join()) {
        return { levelId: level.id, board: saved.board, moves: saved.moves, score: saved.score, ended: Boolean(saved.ended), rewarded: Boolean(saved.rewarded), combat: oldCombat };
      }
      if (oldCombat) return newBattle(initialLevel(), oldCombat.team, oldCombat.upgrades ?? {}, oldCombat.renown ?? 0);
    }
  } catch (error) { console.error('读取战斗存档失败', error); }
  const profile = campaign.load();
  return newBattle(initialLevel(), profile.team, profile.upgrades, 0);
}
let state = loadState();
const currentLevel = () => levelById(state.levelId) ?? initialLevel();
const save = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (error) { console.error('保存战斗存档失败', error); } };
export function resetBattle(): void {
  localStorage.removeItem(SAVE_KEY);
  const profile = campaign.load();
  state = newBattle(initialLevel(), profile.team, profile.upgrades, 0);
}
export const getCombat = (): CombatState => state.combat;
export const getBattleLevelId = (): string => state.levelId;
export function selectLevel(id: string): boolean {
  const level = levelById(id);
  if (!level || !isUnlocked(campaign.load(), id) || (id !== 'opening' && level.faction !== progress.load().factionId)) return false;
  if (state.levelId !== id) { state = newBattle(level, state.combat.team, state.combat.upgrades, state.combat.renown); save(); }
  return true;
}
export function setTeam(team: [string, string, string]): void {
  campaign.setTeam(team);
  state = newBattle(currentLevel(), team, state.combat.upgrades, state.combat.renown);
  save();
}
export function trainHero(id: string, type: 'level' | 'stars'): boolean {
  const result = type === 'stars' ? applyEarnedStar(state.combat, id) : upgradeHero(state.combat, id, type);
  if (!result.used) return false;
  if (type === 'stars' && !campaign.upgradeStar(id)) return false;
  state.combat = result.state;
  if (type === 'level') campaign.setUpgrade(id, state.combat.upgrades[id]);
  save(); return true;
}
const label = (tile: Tile) => units.find((unit) => unit.id === tile.kind)!;
const coord = ([r, c]: Cell) => `${r}-${c}`;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms));

export function battleMarkup(factionName: string): string {
  const level = currentLevel();
  const combat = state.combat, enemy = getEnemy(combat);
  const main = heroes.find((entry) => entry.id === combat.team[0])!;
  return `<main class="battle-page"><div class="battle-heading"><div><span class="battle-kicker">${level.chapter} · 公元 ${level.year} 年 · ${factionName}</span><h1>${level.name}</h1><p>${level.background}</p><p class="battle-perspective">${level.perspective}</p></div><div class="battle-heading-actions"><button id="battle-pause" class="battle-pause" type="button">暂停</button><button class="battle-exit" data-view="journey">返回关卡</button></div></div>
    <div class="battle-layout"><section class="battle-panel"><div class="combat-hud"><div class="combat-enemy">${enemyPortraitMarkup(enemy.id, enemy.name, enemy.type)}<div><small id="enemy-rank">${enemy.type === 'boss' ? '章节 Boss' : enemy.type === 'elite' ? '精英敌将' : '普通敌兵'}</small><strong id="enemy-name">${enemy.name}</strong><div class="combat-health"><i id="enemy-health-fill" style="width:${Math.round(combat.enemyHp / enemy.hp * 100)}%"></i></div><small id="enemy-health">${combat.enemyHp} / ${enemy.hp}</small></div></div><div class="combat-player"><div><small>我方队伍</small><strong id="team-names">${combat.team.map((id) => heroes.find((entry) => entry.id === id)?.name).join(' · ')}</strong><div class="combat-health player-health"><i id="player-health-fill" style="width:${Math.round(combat.hp / combat.maxHp * 100)}%"></i></div><small id="player-health">${combat.hp} / ${combat.maxHp} · 护盾 ${combat.shield}</small></div>${portraitMarkup(combat.team[0], main.name, "combat-portrait player-portrait")}</div></div><div class="battle-stats"><div><small>剩余步数</small><strong id="battle-moves">${state.moves}</strong></div><div><small>当前战功</small><strong id="battle-score">${state.score}</strong></div><div><small>连击数</small><strong id="battle-chain">0</strong></div></div><div id="combo-banner" class="combo-banner" aria-live="polite"></div><div id="battle-impact" class="battle-impact" aria-hidden="true"></div><div id="battle-board" class="battle-board" role="grid" aria-label="七乘七三消棋盘"></div><div class="skill-bar"><div><strong>${main.name} · ${main.active.name}</strong><small id="skill-energy">能量 ${combat.energy} / ${main.active.cost}</small></div><button id="cast-skill" type="button" ${combat.energy < main.active.cost || combat.outcome !== 'ongoing' ? 'disabled' : ''}>释放主将技能</button></div><div id="battle-message" class="battle-message" aria-live="polite">消除兵种攻击敌人，完成连锁后敌人反击。</div><div id="battle-modal" class="battle-modal" hidden></div></section>
    <aside class="battle-sidebar"><div class="battle-side-title">本关目标 <span>${level.objective.text}</span></div><div class="battle-side-rule"><b>胜利条件</b><p>${level.objective.text}${level.objective.type === 'protect' ? ` · 已坚持 <span id="protect-turns">${combat.turns ?? 0}</span> / ${combat.objective?.turns ?? 5} 次行动` : ''}</p><b>首次通关奖励</b><p>银两 ${level.firstRewards.silver} · 培养材料 ${level.firstRewards.material} · ${Object.entries(level.firstRewards.shards).map(([id, count]) => `${heroes.find((entry) => entry.id === id)?.name}碎片 ${count}`).join('')}</p><b>三星条件</b><p>胜利时剩余 ${level.stars.threeMoves} 步且战功达到 ${level.stars.threeScore}</p></div><div class="battle-side-title">兵种图谱 <span>五军列阵</span></div><div class="unit-legend">${units.map((unit) => `<div><span style="--unit-color:${unit.color}">${unit.icon}</span>${unit.name}</div>`).join('')}</div><div class="battle-side-rule"><b>战场军令</b><p>四连得强化，五连得军令，L / T 组合得范围爆发。连续消除只消耗一次行动。</p></div><button id="battle-restart" class="battle-restart" type="button">重新开局</button></aside></div></main>`;
}

export function mountBattle(root: HTMLElement): void {
  const board = root.querySelector<HTMLElement>('#battle-board')!;
  const message = root.querySelector<HTMLElement>('#battle-message')!;
  const banner = root.querySelector<HTMLElement>('#combo-banner')!;
  const modal = root.querySelector<HTMLElement>('#battle-modal')!;
  const impact = root.querySelector<HTMLElement>('#battle-impact')!;
  let chosen: Cell | null = null;
  let pointerStart: Cell | null = null;
  let busy = false;
  let paused = false;
  let tutorialStep: number | null = progress.load().tutorialSeen ? null : 0;
  const tutorial = ['点击两枚相邻棋子，或在手机上拖动棋子；形成三连才消耗一步。', '四连、五连和 L / T 形会产生特殊棋子。消除越多，主将技能能量越高。', '完整连锁结束后敌人才会反击；盾兵可生成护盾。能量足够时点击主将技能。'];
  const showModal = () => {
    if (tutorialStep !== null) {
      modal.innerHTML = `<div class="battle-modal-panel"><h2>新手教学 · ${tutorialStep + 1} / ${tutorial.length}</h2><p>${tutorial[tutorialStep]}</p><button data-tutorial-next>${tutorialStep === tutorial.length - 1 ? '开始战斗' : '下一步'}</button><button data-tutorial-skip>跳过教学</button></div>`;
      modal.hidden = false;
    } else if (paused) {
      modal.innerHTML = '<div class="battle-modal-panel"><h2>战斗已暂停</h2><p>棋盘与技能暂时无法操作，步数和战局保持不变。</p><button data-resume>继续战斗</button></div>';
      modal.hidden = false;
    } else { modal.hidden = true; modal.innerHTML = ''; }
  };
  modal.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!button) return;
    if (button.hasAttribute('data-tutorial-next')) tutorialStep = tutorialStep !== null && tutorialStep < tutorial.length - 1 ? tutorialStep + 1 : null;
    if (button.hasAttribute('data-tutorial-skip')) tutorialStep = null;
    if (tutorialStep === null) progress.completeTutorial();
    if (button.hasAttribute('data-resume')) { paused = false; startMusic(); }
    showModal();
    updateStats();
  });
  root.querySelector('#battle-pause')!.addEventListener('click', () => {
    if (busy || tutorialStep !== null || state.ended) return;
    paused = true; stopMusic(); showModal();
    updateStats();
  });
  const gameOver = () => paused || tutorialStep !== null || state.ended || state.moves <= 0 || state.combat.outcome !== 'ongoing';
  const settle = () => {
    state.ended = state.combat.outcome !== 'ongoing';
    if (state.combat.outcome === 'victory' && !state.rewarded) {
      const result = campaign.completeLevel(state.levelId, state.score, state.moves);
      state.rewarded = true;
      message.textContent = `胜利！${result.stars} 星通关。${result.first ? '首次' : '重复'}奖励：银两 ${result.reward.silver}、培养材料 ${result.reward.material}、武将碎片。`;
      playSfx('victory');
    } else if (state.combat.outcome === 'defeat') { message.textContent = '战斗失败，可重新开局挑战。'; playSfx('defeat'); }
    if (state.ended && board.isConnected) {
      const result = document.createElement('div');
      result.className = 'battle-result';
      result.innerHTML = `<strong>${state.combat.outcome === 'victory' ? '凯旋' : '败阵'}</strong><small>${state.combat.outcome === 'victory' ? '胜负已定，奖励已入囊中' : '整军再战'}</small>`;
      root.querySelector('.battle-panel')!.append(result);
      setTimeout(() => result.remove(), 1350);
    }
  };
  const animateUnit = async (clears: ClearBatch[]) => {
    const order: ClearBatch['kind'][] = ['cavalry', 'archer', 'spear', 'infantry', 'shield'];
    const kinds = order.filter((entry) => clears.some((clear) => clear.kind === entry));
    if (!kinds.length || !board.isConnected) return;
    const names = { cavalry: '骑兵冲锋', archer: '弓箭齐射', spear: '枪阵突击', infantry: '步兵进击', shield: '盾阵掩护' };
    impact.className = 'battle-impact show';
    impact.innerHTML = kinds.map((kind) => `<span class="attack-${kind}">${names[kind]}</span>`).join('');
    playSfx('battle');
    await sleep(330);
    impact.className = 'battle-impact';
  };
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
    const combat = state.combat, enemy = getEnemy(combat);
    root.querySelector('#battle-chain')!.textContent = root.querySelector('#battle-chain')!.textContent ?? '0';
    root.querySelector('#enemy-rank')!.textContent = enemy.type === 'boss' ? '章节 Boss' : enemy.type === 'elite' ? '精英敌将' : '普通敌兵';
    root.querySelector('#enemy-name')!.textContent = enemy.name;
    const enemyPortrait = root.querySelector<HTMLElement>('.enemy-portrait')!;
    if (enemyPortrait.dataset.enemy !== enemy.id) enemyPortrait.outerHTML = enemyPortraitMarkup(enemy.id, enemy.name, enemy.type);
    root.querySelector('#enemy-health')!.textContent = `${Math.max(0, combat.enemyHp)} / ${enemy.hp}`;
    (root.querySelector<HTMLElement>('#enemy-health-fill')!).style.width = `${Math.max(0, Math.round(combat.enemyHp / enemy.hp * 100))}%`;
    root.querySelector('#player-health')!.textContent = `${combat.hp} / ${combat.maxHp} · 护盾 ${combat.shield}`;
    (root.querySelector<HTMLElement>('#player-health-fill')!).style.width = `${Math.round(combat.hp / combat.maxHp * 100)}%`;
    const main = heroes.find((entry) => entry.id === combat.team[0])!;
    root.querySelector('#skill-energy')!.textContent = `能量 ${combat.energy} / ${main.active.cost}`;
    const protect = root.querySelector('#protect-turns');
    if (protect) protect.textContent = String(combat.turns ?? 0);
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
      const enemyCard = root.querySelector<HTMLElement>('.combat-enemy')!;
      if (getEnemy(state.combat).type === 'boss' && damages.some((item) => item.text.startsWith(getEnemy(state.combat).name))) enemyCard.classList.add('boss-hit');
      if (events.some((item) => item.type === 'critical')) enemyCard.classList.add('critical-hit');
      const portrait = root.querySelector<HTMLElement>('.enemy-portrait')!;
      portrait.classList.add('combat-hit');
      banner.textContent = `${events.some((item) => item.type === 'critical') ? '暴击 ' : ''}-${damages.reduce((sum, item) => sum + item.amount, 0)}`;
      banner.classList.add('visible');
      await sleep(350);
      portrait.classList.remove('combat-hit'); enemyCard.classList.remove('boss-hit', 'critical-hit'); banner.classList.remove('visible');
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
      playSfx('clear');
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
      playSfx('swap');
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
        campaign.recordTurn(clears.reduce((sum, clear) => sum + clear.count, 0), result.chainCount);
        root.querySelector('#battle-chain')!.textContent = String(result.chainCount);
        await animateUnit(clears);
        await animateCombat(combatResult.events);
        settle();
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
    const tile = (event.target as HTMLElement).closest('.battle-tile');
    tile?.classList.add('pressed');
    if ('vibrate' in navigator) navigator.vibrate(8);
    board.setPointerCapture(event.pointerId);
  });
  board.addEventListener('pointerup', (event) => {
    board.querySelectorAll('.battle-tile.pressed').forEach((tile) => tile.classList.remove('pressed'));
    if (busy || gameOver() || !pointerStart) return;
    const end = pickCell(event), start = pointerStart;
    pointerStart = null;
    if (!end) return;
    if (coord(start) !== coord(end)) { void play(start, end); return; }
    if (chosen && Math.abs(chosen[0] - end[0]) + Math.abs(chosen[1] - end[1]) === 1) { void play(chosen, end); return; }
    chosen = end; paint(state.board);
  });
  root.querySelector('#battle-restart')!.addEventListener('click', () => {
    if (busy || paused || tutorialStep !== null || !window.confirm('确定重新开始本关吗？当前战功将清零。')) return;
    state = newBattle(currentLevel(), state.combat.team, state.combat.upgrades, state.combat.renown);
    chosen = null; save(); paint(state.board); updateStats();
    message.textContent = '新战局已开始。';
  });
  root.querySelector('#cast-skill')!.addEventListener('click', async () => {
    if (busy || gameOver()) return;
    const result = castSkill(state.combat);
    if (!result.used) return;
    busy = true;
    try {
      playSfx('skill');
      state.combat = result.state;
      await animateCombat(result.events);
      settle();
      updateStats(); save();
    } finally { busy = false; }
  });
  paint(state.board);
  showModal();
  if (state.ended || state.moves <= 0 || state.combat.outcome !== 'ongoing') message.textContent = state.combat.outcome === 'victory' ? '本关已获胜，可重新开局。' : '战斗已结束，可重新开局。';
}
