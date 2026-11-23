import './style.css';
import factionsData from './data/factions.json' with { type: 'json' };
import heroesData from './data/combatHeroes.json' with { type: 'json' };
import { createGame } from './game/createGame';
import { battleMarkup, mountBattle, resetBattle } from './game/BattleView';
import { teamMarkup, mountTeam } from './game/TeamView';
import { createProgressStore } from './state/progress';

type View = 'home' | 'factions' | 'heroes' | 'achievements' | 'settings' | 'journey' | 'battle' | 'team';
type Faction = (typeof factionsData)[number];

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('Missing app root');
const store = createProgressStore(window.localStorage);
let view: View = 'home';
let selectedId = store.load().factionId ?? factionsData[0].id;
let heroFilter = 'all';

app.innerHTML = `<div class="landscape" aria-hidden="true"></div><div id="phaser-layer" aria-hidden="true"></div><div id="screen"></div>`;
const screen = document.querySelector<HTMLDivElement>('#screen')!;

function factionById(id: string | null): Faction | undefined {
  return factionsData.find((faction) => faction.id === id);
}

function playTap(): void {
  if (!store.load().soundEnabled) return;
  try {
    const AudioContextClass = window.AudioContext;
    const context = new AudioContextClass();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(660, context.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(440, context.currentTime + 0.12);
    gain.gain.setValueAtTime(0.035, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.15);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.16);
    oscillator.onended = () => { void context.close(); };
  } catch (error) {
    console.error('音效播放失败', error);
  }
}

function shell(content: string, active: View = view): string {
  return `<header class="topbar">
    <button class="brand-mark" data-view="home" aria-label="返回首页"><span>弈</span></button>
    <div class="topbar-title">三国 <span>·</span> 弈天下 <small>山河为局，群雄为子</small></div>
    <nav class="desktop-nav" aria-label="主导航">
      <button data-view="home" class="${active === 'home' ? 'active' : ''}">首页</button>
      <button data-view="factions" class="${active === 'factions' ? 'active' : ''}">势力</button>
      ${store.load().factionId ? `<button data-view="battle" class="${active === 'battle' ? 'active' : ''}">战场</button>` : ''}
      ${store.load().factionId ? `<button data-view="team" class="${active === 'team' ? 'active' : ''}">编队</button>` : ''}
      <button data-view="heroes" class="${active === 'heroes' ? 'active' : ''}">武将图鉴</button>
      <button data-view="achievements" class="${active === 'achievements' ? 'active' : ''}">成就</button>
      <button data-view="settings" class="${active === 'settings' ? 'active' : ''}">设置</button>
    </nav>
  </header>${content}<footer class="footer"><span>三国 · 弈天下</span><span>壹 · 初入山河</span><span>第一阶段 / 项目序章</span></footer>`;
}

function renderHome(): string {
  const saved = factionById(store.load().factionId);
  return shell(`<main class="home-layout">
    <section class="hero-copy">
      <div class="eyebrow"><span class="eyebrow-line"></span> 三国题材 · 水墨策略之旅</div>
      <div class="hero-title-wrap"><span class="vertical-note">以天地为盘<br>落子定乾坤</span><h1>三国<span class="title-dot">·</span><br><em>弈天下</em></h1></div>
      <p class="hero-lead">山河为局，群雄为子。</p>
      <p class="hero-description">风起汉末，天下如棋。择一方所向，与群英同赴这场未完的山河之约。</p>
      <div class="hero-actions"><button class="primary-button" data-view="factions"><span class="button-seal">启</span><span>${saved ? '继续旅程' : '开始游戏'}<small>${saved ? `已选择${saved.name} · 查看势力` : '选择势力 · 开启序章'}</small></span><span class="button-chevron">›</span></button><button class="text-button" data-view="heroes">阅武将图鉴 <span>›</span></button></div>
      <div class="home-meta"><span>◎ 四方势力</span><span>◎ 十二位名将</span><span>◎ 本地存档</span></div>
    </section>
    <aside class="hero-art" aria-label="水墨城楼与战旗插画"><div class="art-frame"><div class="art-inner"><span class="art-topline">THE REALM AWAITS</span><div class="art-title">江山<br>如画</div><span class="art-seal">天下</span><span class="art-bottomline">一念既起 · 万山无阻</span></div></div><div class="art-caption">卷 · 壹　乱世初启</div></aside>
    <div class="home-rail"><span>卷轴初展</span><i></i><span>东汉末年 · 群雄并起</span></div>
  </main>`, 'home');
}

function pageIntro(kicker: string, title: string, description: string): string {
  return `<div class="page-heading"><div class="eyebrow"><span class="eyebrow-line"></span>${kicker}</div><h1>${title}</h1><p>${description}</p></div>`;
}

function renderFactions(): string {
  const selected = factionById(selectedId) ?? factionsData[0];
  return shell(`<main class="page-content faction-page">${pageIntro('CHOOSE YOUR ALLEGIANCE · 择势而行', '择一方，定山河', '四方风云，各有其道。选择你的起点，序章由此展开。')}
    <div class="faction-grid">${factionsData.map((faction) => `<button class="faction-card ${selected.id === faction.id ? 'selected' : ''}" style="--faction-color:${faction.color}" data-select="${faction.id}" aria-pressed="${selected.id === faction.id}"><span class="faction-card-top"><span>${faction.terrain}</span><span class="faction-check">${selected.id === faction.id ? '已选' : '选择'}</span></span><span class="faction-emblem">${faction.emblem}</span><span class="faction-name">${faction.name}</span><span class="faction-subtitle">${faction.subtitle}</span><span class="faction-people">${faction.representatives.join(' · ')}</span></button>`).join('')}</div>
    <section class="faction-detail" style="--faction-color:${selected.color}"><div><span class="detail-label">当前所选 · ${selected.terrain}</span><h2>${selected.name}<small>${selected.motto}</small></h2><p>${selected.description}</p><div class="detail-people">代表人物 <strong>${selected.representatives.join('　·　')}</strong></div></div><button class="primary-button compact" data-action="confirm-faction"><span>确认加入${selected.name}</span><span class="button-chevron">›</span></button></section>
  </main>`, 'factions');
}

function renderHeroes(): string {
  const filtered = heroFilter === 'all' ? heroesData : heroesData.filter((hero) => hero.faction === heroFilter);
  return shell(`<main class="page-content">${pageIntro('HEROES OF THE REALM · 群英列传', '武将图鉴', '十二名武将全部开局解锁。主将释放主动技，副将提供被动增益。')}
    <div class="filter-row" role="group" aria-label="按势力筛选"><button data-filter="all" class="${heroFilter === 'all' ? 'active' : ''}">全部</button>${factionsData.map((faction) => `<button data-filter="${faction.id}" class="${heroFilter === faction.id ? 'active' : ''}">${faction.name}</button>`).join('')}</div>
    <div class="hero-grid">${filtered.map((hero) => { const faction = factionById(hero.faction)!; return `<article class="hero-card" style="--faction-color:${faction.color}"><div class="hero-card-head"><span class="hero-avatar">${hero.name.slice(0, 1)}</span><span class="hero-faction">${faction.name}</span></div><h2>${hero.name}</h2><p class="hero-title">${hero.title} · ${hero.role}</p><div class="hero-card-line"></div><p><b>主动技能</b> ${hero.active.name}</p><p><b>副将被动</b> ${hero.passive.name}</p><small>${hero.growth.focus}成长 · ${hero.active.description}</small></article>`; }).join('')}</div>
  </main>`, 'heroes');
}

function renderAchievements(): string {
  const unlocked = store.load().achievements.includes('first-allegiance');
  return shell(`<main class="page-content narrow-page">${pageIntro('CHRONICLE · 行旅纪事', '成就系统', '每一次决定，都将成为你在天下棋局中留下的印记。')}
    <div class="achievement-summary"><span class="summary-number">${unlocked ? '01' : '00'}<small> / 01</small></span><div><strong>已达成成就</strong><p>新的篇章开放后，将有更多成就等待解锁。</p></div></div>
    <article class="achievement-card ${unlocked ? 'unlocked' : ''}"><div class="achievement-icon">${unlocked ? '印' : '锁'}</div><div><span class="detail-label">${unlocked ? '已解锁' : '尚未解锁'}</span><h2>初定盟约</h2><p>首次选择并加入一个势力。</p></div><span class="achievement-status">${unlocked ? '已达成' : '待完成'}</span></article>
  </main>`, 'achievements');
}

function renderSettings(): string {
  const progress = store.load();
  return shell(`<main class="page-content narrow-page">${pageIntro('SETTINGS · 调整行囊', '游戏设置', '你的偏好与旅程进度保存在当前浏览器。')}
    <section class="settings-panel"><div class="setting-row"><div><h2>界面音效</h2><p>点击操作时播放轻柔提示音</p></div><button class="toggle ${progress.soundEnabled ? 'on' : ''}" data-action="toggle-sound" role="switch" aria-checked="${progress.soundEnabled}" aria-label="界面音效"><span></span></button></div><div class="setting-row"><div><h2>本地存档</h2><p>${progress.factionId ? `当前势力：${factionById(progress.factionId)?.name}` : '尚未选择势力'}</p></div><button class="outline-button" data-action="reset-progress">重置存档</button></div></section>
    <p class="settings-note">存档仅保存在此设备的浏览器中。清除浏览器数据也会移除存档。</p>
  </main>`, 'settings');
}

function renderJourney(): string {
  const faction = factionById(store.load().factionId);
  if (!faction) { view = 'factions'; return renderFactions(); }
  return shell(`<main class="page-content journey-page"><div class="journey-seal" style="--faction-color:${faction.color}">${faction.emblem}</div><div class="eyebrow"><span class="eyebrow-line"></span> THE JOURNEY BEGINS</div><h1>一诺既定，<br>山河待弈。</h1><p>你已加入<strong>${faction.name}</strong>。这份选择已写入本地存档，并解锁成就「初定盟约」。</p><div class="journey-note">首关「虎牢关前」已开启：编成一主将、两副将，消除兵种迎战守关敌军。</div><div class="journey-actions"><button class="primary-button compact" data-view="team">排兵布阵 <span class="button-chevron">›</span></button><button class="text-button" data-view="battle">继续战斗</button><button class="text-button" data-view="heroes">查看武将图鉴</button><button class="text-button" data-view="factions">重新选择势力</button></div></main>`, 'factions');
}

function renderBattle(): string {
  const faction = factionById(store.load().factionId);
  if (!faction) { view = 'factions'; return renderFactions(); }
  return shell(battleMarkup(faction.name), 'battle');
}

function renderTeam(): string {
  if (!store.load().factionId) { view = 'factions'; return renderFactions(); }
  return shell(teamMarkup(), 'team');
}

function render(): void {
  screen.innerHTML = ({home: renderHome, factions: renderFactions, heroes: renderHeroes, achievements: renderAchievements, settings: renderSettings, journey: renderJourney, battle: renderBattle, team: renderTeam})[view]();
  if (view === 'battle') mountBattle(screen);
  if (view === 'team') mountTeam(screen, () => { view = 'battle'; render(); });
  window.scrollTo(0, 0);
}

screen.addEventListener('click', (event) => {
  const target = event.target as HTMLElement;
  const button = target.closest<HTMLButtonElement>('button');
  if (!button) return;
  playTap();
  if (button.dataset.view) { view = button.dataset.view as View; render(); return; }
  if (button.dataset.select) { selectedId = button.dataset.select; render(); return; }
  if (button.dataset.filter) { heroFilter = button.dataset.filter; render(); return; }
  if (button.dataset.action === 'confirm-faction') {
    try {
      if (store.load().factionId && store.load().factionId !== selectedId) resetBattle();
      store.chooseFaction(selectedId); view = 'journey'; render();
    }
    catch (error) { window.alert(`存档失败：${error instanceof Error ? error.message : '未知错误'}`); }
  }
  if (button.dataset.action === 'toggle-sound') {
    try { store.setSoundEnabled(!store.load().soundEnabled); render(); }
    catch (error) { window.alert(`设置保存失败：${error instanceof Error ? error.message : '未知错误'}`); }
  }
  if (button.dataset.action === 'reset-progress' && window.confirm('确定清除当前势力选择、成就和设置吗？')) {
    try { store.reset(); resetBattle(); selectedId = factionsData[0].id; render(); }
    catch (error) { window.alert(`存档重置失败：${error instanceof Error ? error.message : '未知错误'}`); }
  }
});

render();
createGame(document.querySelector<HTMLElement>('#phaser-layer')!);
