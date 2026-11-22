import Phaser from 'phaser';
import { AmbientScene } from './AmbientScene';

export function createGame(parent: HTMLElement): Phaser.Game {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    transparent: true,
    scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [AmbientScene],
    render: { antialias: true },
    input: { activePointers: 2 }
  });
}
