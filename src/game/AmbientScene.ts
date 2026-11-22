import Phaser from 'phaser';

export class AmbientScene extends Phaser.Scene {
  private flecks: Phaser.GameObjects.Arc[] = [];

  constructor() { super('AmbientScene'); }

  create(): void {
    for (let index = 0; index < 24; index++) {
      const fleck = this.add.circle(0, 0, Phaser.Math.Between(1, 2), 0xe7d4a7, Math.random() * 0.4 + 0.12);
      fleck.setData('speed', Math.random() * 0.25 + 0.12);
      this.flecks.push(fleck);
    }
    this.scale.on('resize', this.positionFlecks, this);
    this.positionFlecks();
  }

  update(): void {
    const height = this.scale.height;
    for (const fleck of this.flecks) {
      fleck.y -= fleck.getData('speed') as number;
      fleck.x += Math.sin((this.time.now + fleck.y * 80) / 1800) * 0.05;
      if (fleck.y < -5) fleck.y = height + 5;
    }
  }

  private positionFlecks(): void {
    this.flecks.forEach((fleck, index) => {
      fleck.x = ((index * 97 + 30) % 1000) / 1000 * this.scale.width;
      fleck.y = ((index * 173 + 45) % 1000) / 1000 * this.scale.height;
    });
  }
}
