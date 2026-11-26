import './style.css';
import factionsData from './data/factions.json' with { type: 'json' };
import heroesData from './data/combatHeroes.json' with { type: 'json' };
import heroProfiles from './data/heroProfiles.json' with { type: 'json' };
import { createGame } from './game/createGame';
import { battleMarkup, mountBattle, resetBattle, selectLevel, getBattleLevelId } from './game/BattleView';
import { teamMarkup, mountTeam } from './game/TeamView';
import { createProgressStore } from './state/progress';
import { achievementConfigs, createCampaignStore, firstLevel, isUnlocked, levelsFor } from './state/campaign';
import { backgroundFor, mountArtFallback, portraitMarkup } from './game/art';
import { assetUrl } from './game/assetUrl';
import { playSfx, startMusic, stopMusic } from './game/audio';
import { mountSaveRecovery, saveRecoveryMarkup } from './game/saveRecovery';
import { BACKUP_KEY } from './state/saveTransfer';
import './game/campaign-ui.css';
import './game/art.css';
import './game/phase5.css';

type View = 'home' | 'factions' | 'heroes' | 'achievements' | 'settings' | 'journey' | 'battle' | 'team';
type Faction = (typeof factionsData)[number];

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('Missing app root');
document.documentElement.style.setProperty('--landscape-image', `url("${assetUrl('/landscape.svg', import.meta.env.BASE_URL)}")`);
const store = createProgressStore(window.localStorage);
const campaign = createCampaignStore(window.localStorage);
let view: View = 'home';
let selectedId = store.load().factionId ?? factionsData[0].id;
let heroFilter = 'all';
let cleanupRecovery = () => {};

app.innerHTML = `<div class="landscape" aria-hidden="true"></div><div id="phaser-layer" aria-hidden="true"></div><div id="screen"></div><div id="loading-curtain" class="loading-curtain" aria-live="polite"><span>三国 · 弈天下</span><b>山河为局，正在启卷</b></div>`;
const screen = document.querySelector<HTMLDivElement>('#screen')!;
mountArtFallback(screen);

function factionById(id: string | null): Faction | undefined {
  return factionsData.find((faction) => faction.id === id);
}

function playTap(): void {
  playSfx('tap');
  startMusic();
}

function shell(content: string, active: View = view): string {
  return `<header class="topbar">
    <button class="brand-mark" data-view="home" aria-label="返回首页"><span>弈</span></button>
    <div class="topbar-title">三国 <span>·</span> 弈天下 <small>山河为局，群雄为子</small></div>
    <nav class="desktop-nav" aria-label="主导航">
      <button data-view="home" class="${active === 'home' ? 'active' : ''}">首页</button>
      <button data-view="factions" class="${active === 'factions' ? 'active' : ''}">势力</button>
      ${store.load().factionId ? `<button data-view="journey" class="${active === 'journey' ? 'active' : ''}">关卡</button><button data-view="battle" class="${active === 'battle' ? 'active' : ''}">战场</button>` : ''}
      ${store.load().factionId ? `<button data-view="team" class="${active === 'team' ? 'active' : ''}">编队培养</button>` : ''}
      <button data-view="heroes" class="${active === 'heroes' ? 'active' : ''}">武将图鉴</button>
      <button data-view="achievements" class="${active === 'achievements' ? 'active' : ''}">成就</button>
      <button data-view="settings" class="${active === 'settings' ? 'active' : ''}">设置</button>
    </nav>
  </header>${content}<footer class="footer"><span>三国 · 弈天下</span><span>四方历史路线 · 首批十二关</span><span>第五阶段 / 水墨新卷</span></footer>`;
}

function renderHome(): string {
  const saved = factionById(store.load().factionId);
  return shell(`<main class="home-layout">
    <section class="hero-copy">
      <div class="eyebrow"><span class="eyebrow-line"></span> 三国题材 · 水墨策略之旅</div>
      <div class="hero-title-wrap"><span class="vertical-note">以天地为盘<br>落子定乾坤</span><h1>三国<span class="title-dot">·</span><br><em>弈天下</em></h1></div>
      <p class="hero-lead">山河为局，群雄为子。</p>
      <p class="hero-description">风起汉末，天下如棋。择一方所向，与群英同赴这场未完的山河之约。</p>
      <div class="hero-actions"><button class="primary-button" data-view="${saved ? 'journey' : 'factions'}"><span class="button-seal">启</span><span>${saved ? '继续旅程' : '开始游戏'}<small>${saved ? `已选择${saved.name} · 查看关卡` : '选择势力 · 开启序章'}</small></span><span class="button-chevron">›</span></button><button class="text-button" data-view="heroes">阅武将图鉴 <span>›</span></button>${saved ? '' : '<button class="text-button" data-view="settings">找回旧存档 ›</button>'}</div>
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
  const profile = campaign.load();
  return shell(`<main class="page-content">${pageIntro('HEROES OF THE REALM · 群英列传', '武将图鉴', '十二名武将全部开局解锁。主将释放主动技，副将提供被动增益。')}
    <div class="hero-training-entry"><div><strong>武将培养</strong><span>技能升级消耗战功；升星消耗专属碎片、培养材料和银两。</span></div><button data-view="${store.load().factionId ? 'team' : 'factions'}">${store.load().factionId ? '前往武将培养' : '先选择势力，再培养'}</button></div>
    <div class="filter-row" role="group" aria-label="按势力筛选"><button data-filter="all" class="${heroFilter === 'all' ? 'active' : ''}">全部</button>${factionsData.map((faction) => `<button data-filter="${faction.id}" class="${heroFilter === faction.id ? 'active' : ''}">${faction.name}</button>`).join('')}</div>
    <div class="hero-grid">${filtered.map((hero) => { const faction = factionById(hero.faction)!; const lore = heroProfiles[hero.id as keyof typeof heroProfiles]; const upgrade = profile.upgrades[hero.id] ?? { level: hero.active.level, stars: hero.stars }; return `<article class="hero-card hero-detail-card" style="--faction-color:${faction.color};--portrait-accent:${lore.accent}"><div class="hero-card-head">${portraitMarkup(hero.id, hero.name)}<span class="hero-faction">${faction.name} · ${lore.quality}</span></div><h2>${hero.name} <small>${'★'.repeat(upgrade.stars)}${'☆'.repeat(6 - upgrade.stars)}</small></h2>${store.load().factionId ? `<button class="hero-train-button" data-train="${hero.id}">培养${hero.name} · 技能 / 升星</button>` : ''}<p class="hero-title">${hero.title} · ${hero.role}</p><div class="hero-card-line"></div><p><b>属性</b> 生命成长 +${(upgrade.stars - 1) * hero.growth.hpPerStar} · 技能强化 +${Math.round((upgrade.stars - 1) * hero.growth.powerPerStar * 100)}%</p><p><b>主动 Lv.${upgrade.level}</b> ${hero.active.name}：${hero.active.description}</p><p><b>副将被动</b> ${hero.passive.name}：${hero.passive.description}</p><small>${lore.bio}</small><small>专属碎片 ${profile.shards[hero.id] ?? 0} · ${hero.growth.focus}成长</small></article>`; }).join('')}</div>
  </main>`, 'heroes');
}

function renderAchievements(): string {
  const unlocked = store.load().achievements.includes('first-allegiance');
  const profile = campaign.load();
  const total = achievementConfigs.length + 1, achieved = profile.achievements.length + Number(unlocked);
  return shell(`<main class="page-content narrow-page">${pageIntro('CHRONICLE · 行旅纪事', '成就系统', '每一次决定，都将成为你在天下棋局中留下的印记。')}
    <div class="achievement-summary"><span class="summary-number">${String(achieved).padStart(2, '0')}<small> / ${String(total).padStart(2, '0')}</small></span><div><strong>已达成成就</strong><p>已完成的成就可领取银两与培养材料。</p></div></div>
    <article class="achievement-card ${unlocked ? 'unlocked' : ''}"><div class="achievement-icon">${unlocked ? '印' : '锁'}</div><div><span class="detail-label">${unlocked ? '已解锁' : '尚未解锁'}</span><h2>初定盟约</h2><p>首次选择并加入一个势力。</p></div><span class="achievement-status">${unlocked ? '已达成' : '待完成'}</span></article>
    <div class="achievement-list">${achievementConfigs.map((entry) => { const done = profile.achievements.includes(entry.id), claimed = profile.claimed.includes(entry.id); const progress = Math.min(entry.target, profile.counters[entry.metric as keyof typeof profile.counters] ?? 0); return `<article class="achievement-card ${done ? 'unlocked' : ''}"><div class="achievement-icon">${done ? '印' : '锁'}</div><div><span class="detail-label">${progress} / ${entry.target}</span><h2>${entry.name}</h2><p>${entry.description} · 银两 ${entry.reward.silver} / 材料 ${entry.reward.material}</p></div><button class="achievement-claim" data-claim="${entry.id}" ${!done || claimed ? 'disabled' : ''}>${claimed ? '已领取' : done ? '领取' : '未达成'}</button></article>`; }).join('')}</div>
  </main>`, 'achievements');
}

function renderSettings(): string {
  const progress = store.load();
  return shell(`<main class="page-content narrow-page">${pageIntro('SETTINGS · 调整行囊', '游戏设置', '你的偏好与旅程进度保存在当前浏览器。')}
    <section class="settings-panel"><div class="setting-row"><div><h2>游戏音效</h2><p>交换、消除、技能和战斗提示音</p></div><button class="toggle ${progress.soundEnabled ? 'on' : ''}" data-action="toggle-sound" role="switch" aria-checked="${progress.soundEnabled}" aria-label="游戏音效"><span></span></button></div><div class="setting-row"><div><h2>背景音乐</h2><p>轻柔循环配乐，默认关闭</p></div><button class="toggle ${progress.musicEnabled ? 'on' : ''}" data-action="toggle-music" role="switch" aria-checked="${progress.musicEnabled}" aria-label="背景音乐"><span></span></button></div><div class="setting-row"><div><h2>新手教学</h2><p>重新查看三消与战斗操作说明</p></div><button class="outline-button" data-action="replay-tutorial" ${progress.factionId ? '' : 'disabled'}>重看教学</button></div><div class="setting-row"><div><h2>本地存档</h2><p>${progress.factionId ? `当前势力：${factionById(progress.factionId)?.name}` : '尚未选择势力'} · 银两 ${campaign.load().silver} · 材料 ${campaign.load().material}</p></div><button class="outline-button" data-action="reset-progress">重置存档</button></div></section>${saveRecoveryMarkup()}
    <p class="settings-note">存档仅保存在此设备的浏览器中。清除浏览器数据也会移除存档。</p>
  </main>`, 'settings');
}

function renderJourney(): string {
  const faction = factionById(store.load().factionId);
  if (!faction) { view = 'factions'; return renderFactions(); }
  const profile = campaign.load();
  const route = levelsFor(faction.id);
  return shell(`<main class="page-content campaign-page"><div class="eyebrow"><span class="eyebrow-line"></span> HISTORICAL ROUTE · 四方纪事</div><h1>${faction.name} · 历史路线</h1><p>按年代推进首批三关。全部四条路线均可选择；本版剧情止于三国时期，归晋篇章留待后续。</p><div class="campaign-resource">银两 <b>${profile.silver}</b> · 培养材料 <b>${profile.material}</b> · 已完成 <b>${route.filter((entry) => profile.records[entry.id]).length} / 3</b></div><div class="campaign-grid">${route.map((level, index) => { const locked = !isUnlocked(profile, level.id), record = profile.records[level.id], active = getBattleLevelId() === level.id; return `<article class="campaign-card ${locked ? 'locked' : ''}" style="--faction-color:${faction.color}"><span class="campaign-year">公元 ${level.year} 年 · 第 ${index + 1} 关</span><h2>${level.name}</h2><p>${level.background}</p><p class="campaign-perspective">${level.perspective}</p><div class="campaign-goal">目标：${level.objective.text} · ${level.moves} 步</div><div class="campaign-reward">首次奖励：银两 ${level.firstRewards.silver} · 材料 ${level.firstRewards.material}</div><button data-level="${level.id}" ${locked ? 'disabled' : ''}>${locked ? '通关前一关解锁' : record ? `${'★'.repeat(record.stars)}${'☆'.repeat(3 - record.stars)} · 再次挑战` : active ? '继续当前战斗' : '出征'}</button></article>`; }).join('')}</div><div class="legacy-trial"><div><strong>旧版试炼 · 虎牢关前</strong><p>保留原版 20 步三阵战斗，作为独立挑战；不计入历史路线进度。</p></div><button data-level="opening">${profile.records.opening ? '再次挑战' : '进入试炼'}</button></div><div class="journey-actions"><button class="primary-button compact" data-view="team">编队与培养 <span class="button-chevron">›</span></button><button class="text-button" data-view="battle">当前战斗</button><button class="text-button" data-view="factions">切换势力</button></div></main>`, 'journey');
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
  cleanupRecovery();
  document.documentElement.dataset.view = view;
  document.documentElement.dataset.faction = store.load().factionId ?? 'neutral';
  document.documentElement.style.setProperty('--scene-image', `url("${backgroundFor(view)}")`);
  screen.innerHTML = ({home: renderHome, factions: renderFactions, heroes: renderHeroes, achievements: renderAchievements, settings: renderSettings, journey: renderJourney, battle: renderBattle, team: renderTeam})[view]();
  if (view === 'battle') mountBattle(screen);
  if (view === 'team') mountTeam(screen, () => { view = 'battle'; render(); });
  cleanupRecovery = view === 'settings' ? mountSaveRecovery(screen) : () => {};
  window.scrollTo(0, 0);
}

screen.addEventListener('click', (event) => {
  const target = event.target as HTMLElement;
  const button = target.closest<HTMLButtonElement>('button');
  if (!button) return;
  playTap();
  if (button.dataset.level) {
    if (selectLevel(button.dataset.level)) { view = 'battle'; render(); }
    return;
  }
  if (button.dataset.claim) { campaign.claimAchievement(button.dataset.claim); render(); return; }
  if (button.dataset.train && store.load().factionId && heroesData.some((hero) => hero.id === button.dataset.train)) {
    const id = button.dataset.train;
    view = 'team'; render();
    requestAnimationFrame(() => screen.querySelector<HTMLElement>(`[data-hero-card="${id}"]`)?.scrollIntoView({ block: 'start' }));
    return;
  }
  if (button.dataset.view) { view = button.dataset.view as View; render(); return; }
  if (button.dataset.select) { selectedId = button.dataset.select; render(); return; }
  if (button.dataset.filter) { heroFilter = button.dataset.filter; render(); return; }
  if (button.dataset.action === 'confirm-faction') {
    try {
      const changed = store.load().factionId !== selectedId;
      store.chooseFaction(selectedId);
      if (changed) resetBattle();
      view = 'journey'; render();
    }
    catch (error) { window.alert(`存档失败：${error instanceof Error ? error.message : '未知错误'}`); }
  }
  if (button.dataset.action === 'toggle-sound') {
    try { store.setSoundEnabled(!store.load().soundEnabled); render(); }
    catch (error) { window.alert(`设置保存失败：${error instanceof Error ? error.message : '未知错误'}`); }
  }
  if (button.dataset.action === 'toggle-music') {
    try { const enabled = !store.load().musicEnabled; store.setMusicEnabled(enabled); if (enabled) startMusic(); else stopMusic(); render(); }
    catch (error) { window.alert(`设置保存失败：${error instanceof Error ? error.message : '未知错误'}`); }
  }
  if (button.dataset.action === 'replay-tutorial') { store.replayTutorial(); view = 'battle'; render(); }
  if (button.dataset.action === 'reset-progress' && window.confirm('确定重置本机所有关卡、武将养成、资源、成就与设置吗？') && window.confirm('二次确认：此操作无法撤销。确定永久清除本机存档吗？')) {
    try { stopMusic(); store.reset(); campaign.reset(); resetBattle(); localStorage.removeItem(BACKUP_KEY); selectedId = factionsData[0].id; view = 'settings'; render(); }
    catch (error) { window.alert(`存档重置失败：${error instanceof Error ? error.message : '未知错误'}`); }
  }
});

render();
createGame(document.querySelector<HTMLElement>('#phaser-layer')!);
window.setTimeout(() => document.querySelector('#loading-curtain')?.classList.add('done'), 450);
