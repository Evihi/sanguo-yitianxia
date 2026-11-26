import audio from '../data/audio.json' with { type: 'json' };
import { createProgressStore } from '../state/progress';
import { assetUrl } from './assetUrl';

const settings = createProgressStore(localStorage);
export type EffectName = keyof typeof audio.effects;
let music: HTMLAudioElement | null = null;
let musicRequested = false;
const lastEffect = new Map<EffectName, number>();

export function playSfx(name: EffectName): void {
  if (!settings.load().soundEnabled) return;
  const now = performance.now();
  if (now - (lastEffect.get(name) ?? -Infinity) < 80) return;
  lastEffect.set(name, now);
  const source = audio.effects[name];
  if (!source) return;
  const clip = new Audio(assetUrl(source, import.meta.env.BASE_URL));
  clip.volume = name === 'battle' ? .13 : .17;
  void clip.play().catch((error: unknown) => {
    if (error instanceof DOMException && error.name === 'NotAllowedError') return;
    console.warn('音效播放失败', error);
  });
}

export function startMusic(): void {
  if (!settings.load().musicEnabled || document.hidden) return;
  musicRequested = true;
  music ??= new Audio(assetUrl(audio.music, import.meta.env.BASE_URL));
  music.loop = true;
  music.volume = .085;
  if (music.paused) void music.play().catch((error: unknown) => {
    if (error instanceof DOMException && error.name === 'NotAllowedError') return;
    console.warn('背景音乐播放失败', error);
  });
}

export function stopMusic(): void { music?.pause(); musicRequested = false; }
document.addEventListener('visibilitychange', () => {
  if (document.hidden) music?.pause();
  else if (musicRequested) startMusic();
});
