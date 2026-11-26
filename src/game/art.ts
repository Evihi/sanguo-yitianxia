import art from '../data/art.json' with { type: 'json' };
import { assetUrl } from './assetUrl';

export function portraitMarkup(id: string, name: string, className = 'art-portrait'): string {
  const path = art.portraits[id as keyof typeof art.portraits];
  const loading = className === 'art-portrait' ? 'lazy' : 'eager';
  return `<span class="${className} art-portrait" role="img" aria-label="${name}人物画"><span class="portrait-fallback" aria-hidden="true">${name.slice(0, 1)}</span>${path ? `<img src="${assetUrl(path, import.meta.env.BASE_URL)}" alt="" loading="${loading}" decoding="async" width="600" height="900">` : ''}</span>`;
}

export function enemyPortraitMarkup(id: string, name: string, type: string): string {
  const path = art.enemies[type as keyof typeof art.enemies];
  return `<span class="combat-portrait enemy-portrait art-portrait" data-enemy="${id}" role="img" aria-label="${name}敌军形象"><span class="portrait-fallback" aria-hidden="true">${name.slice(0, 1)}</span>${path ? `<img src="${assetUrl(path, import.meta.env.BASE_URL)}" alt="" loading="eager" decoding="async" width="600" height="900">` : ''}</span>`;
}

export function mountArtFallback(root: HTMLElement): void {
  root.addEventListener('error', (event) => {
    const target = event.target;
    if (target instanceof HTMLImageElement && target.closest('.art-portrait')) {
      const portrait = target.closest('.art-portrait');
      target.remove();
      portrait?.classList.add('portrait-missing');
    }
  }, true);
}

export const backgroundFor = (view: string) => assetUrl(view === 'battle' ? art.backgrounds.battle : view === 'journey' ? art.backgrounds.journey : art.backgrounds.home, import.meta.env.BASE_URL);
