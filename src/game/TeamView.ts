import heroes from '../data/combatHeroes.json' with { type: 'json' };
import config from '../data/combat.json' with { type: 'json' };
import { createCampaignStore, starCost } from '../state/campaign';
import { getCombat, setTeam, trainHero } from './BattleView';
import { portraitMarkup } from './art';
import './team.css';

const roleNames = ['主将 · 主动技能', '副将 · 被动增益', '副将 · 被动增益'];
const campaign = createCampaignStore(localStorage);

export function teamMarkup(): string {
  return `<main class="team-page"><div class="team-heading"><span>群英列阵 · 自由搭配</span><h1>编队与武将培养</h1><p>选择一名主将、两名副将；下方可为全部 12 名武将升级技能或升星。</p></div><div id="team-root"></div></main>`;
}

export function mountTeam(root: HTMLElement, onConfirmed: () => void): void {
  const panel = root.querySelector<HTMLElement>('#team-root')!;
  let draft = [...getCombat().team] as [string, string, string];
  let activeSlot = 0;
  let feedback = '';
  const draw = () => {
    const combat = getCombat();
    const profile = campaign.load();
    panel.innerHTML = `<div class="team-slots">${draft.map((id, index) => {
      const hero = heroes.find((entry) => entry.id === id)!;
      return `<button class="team-slot ${index === activeSlot ? 'active' : ''}" data-slot="${index}"><small>${roleNames[index]}</small><strong>${hero.name}</strong><span>${index === 0 ? hero.active.name : hero.passive.name}</span></button>`;
    }).join('')}</div><div class="team-toolbar"><span>战功 <strong>${combat.renown}</strong> · 银两 <strong>${profile.silver}</strong> · 培养材料 <strong>${profile.material}</strong></span><span>${feedback || '先点上方位置，再选下方武将。'}</span><button data-confirm-team>确认编队 · 进入战场</button></div><div class="team-cultivation-intro"><h2>武将培养</h2><p>技能升级消耗战功；升星消耗该武将碎片、培养材料和银两。资源可通过战斗和关卡奖励获得；材料不足时按钮会显示为不可点击。</p></div>
      <div class="team-grid">${heroes.map((hero) => {
        const upgrade = combat.upgrades[hero.id] ?? { level: hero.active.level, stars: hero.stars };
        const selected = draft.includes(hero.id);
        const cost = starCost(upgrade.stars), shards = profile.shards[hero.id] ?? 0;
        const missing = cost ? [shards < cost.shards ? `碎片 ${cost.shards - shards}` : '', profile.material < cost.material ? `材料 ${cost.material - profile.material}` : '', profile.silver < cost.silver ? `银两 ${cost.silver - profile.silver}` : ''].filter(Boolean).join('、') : '';
        return `<article class="team-card ${selected ? 'assigned' : ''}" data-hero-card="${hero.id}"><button class="team-pick" data-pick="${hero.id}">${portraitMarkup(hero.id, hero.name, 'team-avatar')}<span class="team-card-name"><strong>${hero.name}</strong><small>${hero.title} · ${hero.faction === 'shu' ? '蜀汉' : hero.faction === 'wei' ? '魏国' : hero.faction === 'wu' ? '东吴' : '群雄'}</small></span><span class="team-assigned">${selected ? ['主将', '副将', '副将'][draft.indexOf(hero.id)] : '入队'}</span></button><div class="team-growth"><span>技能 Lv.${upgrade.level} · 星级 ${upgrade.stars} / 6★</span><small>${hero.growth.focus}：每星 +${hero.growth.hpPerStar} 生命 · 专属碎片 ${shards}</small></div><div class="team-upgrades"><button data-upgrade="level" data-hero="${hero.id}" ${combat.renown < config.upgradeSkillCost || upgrade.level >= 5 ? 'disabled' : ''}>技能升级 · 战功 ${config.upgradeSkillCost}</button><button data-upgrade="stars" data-hero="${hero.id}" ${!cost || missing ? 'disabled' : ''}>${cost ? `升至 ${cost.to} 星 · 碎片 ${cost.shards} / 材料 ${cost.material} / 银两 ${cost.silver}` : '已达 6 星'}</button></div><div class="team-upgrade-note">${upgrade.level >= 5 ? '技能已满级' : combat.renown < config.upgradeSkillCost ? `技能还需战功 ${config.upgradeSkillCost - combat.renown}` : '技能可升级'} · ${cost ? missing ? `升星还需${missing}` : '现可升星' : '已达最高星级'}</div><p><b>主动</b> ${hero.active.name}：${hero.active.description}</p><p><b>被动</b> ${hero.passive.name}：${hero.passive.description}</p></article>`;
      }).join('')}</div>`;
  };
  panel.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!button) return;
    if (button.dataset.slot !== undefined) { activeSlot = Number(button.dataset.slot); feedback = ''; draw(); return; }
    if (button.dataset.pick) {
      const other = draft.indexOf(button.dataset.pick);
      if (other >= 0) [draft[activeSlot], draft[other]] = [draft[other], draft[activeSlot]];
      else draft[activeSlot] = button.dataset.pick;
      activeSlot = (activeSlot + 1) % 3; feedback = ''; draw(); return;
    }
    if (button.dataset.upgrade && button.dataset.hero) {
      const worked = trainHero(button.dataset.hero, button.dataset.upgrade as 'level' | 'stars');
      feedback = worked ? '培养成功，战斗属性已提升。' : '材料不足或已达到最高等级。'; draw(); return;
    }
    if (button.hasAttribute('data-confirm-team') && window.confirm('确认编队后会重新开始当前关卡，是否出征？')) {
      setTeam(draft); onConfirmed();
    }
  });
  draw();
}
