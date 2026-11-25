import { mkdirSync, writeFileSync } from 'node:fs';
const sampleRate = 22050;
const directory = new URL('../public/audio/', import.meta.url);
mkdirSync(directory, { recursive: true });
let random = 123456789;
const noise = () => { random = (1664525 * random + 1013904223) >>> 0; return random / 0xffffffff * 2 - 1; };
const tone = (t, frequency, decay = 4) => Math.sin(2 * Math.PI * frequency * t) * Math.exp(-t * decay);
function wav(name, duration, sample) {
  const count = Math.round(duration * sampleRate), buffer = Buffer.alloc(44 + count * 2);
  buffer.write('RIFF', 0); buffer.writeUInt32LE(36 + count * 2, 4); buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16); buffer.writeUInt16LE(1, 20); buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24); buffer.writeUInt32LE(sampleRate * 2, 28); buffer.writeUInt16LE(2, 32); buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36); buffer.writeUInt32LE(count * 2, 40);
  for (let i = 0; i < count; i++) buffer.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(sample(i / sampleRate) * 32767))), 44 + i * 2);
  writeFileSync(new URL(name + '.wav', directory), buffer);
}
wav('swap', .16, t => .14 * (tone(t, 520, 20) + .4 * tone(t, 780, 28)));
wav('clear', .38, t => .12 * (tone(t, 440, 7) + tone(Math.max(0, t - .08), 660, 10) * (t > .08)));
wav('skill', .8, t => .11 * (tone(t, 220 + 300 * t, 2) + .5 * tone(t, 660, 3)) + .012 * noise() * Math.exp(-t * 7));
wav('battle', .42, t => .14 * tone(t, 130 - 45 * t, 8) + .045 * noise() * Math.exp(-t * 12));
wav('victory', 1.6, t => .08 * [0, .24, .48, .72].reduce((sum, offset, i) => sum + (t > offset ? tone(t - offset, [392, 494, 587, 784][i], 2.3) : 0), 0));
wav('defeat', 1.4, t => .09 * [0, .3, .6].reduce((sum, offset, i) => sum + (t > offset ? tone(t - offset, [392, 330, 262][i], 2.5) : 0), 0));
const melody = [220, 0, 294, 330, 392, 0, 330, 294, 220, 0, 196, 220, 294, 0, 220, 0];
wav('music', 32, t => {
  const index = Math.floor(t / 2) % melody.length, within = t % 2, frequency = melody[index];
  const pluck = frequency ? (tone(within, frequency, 2.2) + .27 * tone(within, frequency * 2, 3.2)) * .048 : 0;
  const drone = (Math.sin(2 * Math.PI * 110 * t) + .3 * Math.sin(2 * Math.PI * 220 * t)) * .012;
  return (pluck + drone) * Math.min(1, t / .8, (32 - t) / .8);
});
console.log('Generated original, quiet WAV assets in public/audio');
