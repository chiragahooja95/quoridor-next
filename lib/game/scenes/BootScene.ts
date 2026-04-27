// @ts-nocheck
import type Phaser from 'phaser';
import { C, PAL } from '../constants';
import { getCurrentUser } from '../../auth';

export class BootScene extends (globalThis.Phaser?.Scene ?? class {}) {
  constructor() { super('BootScene'); }

  create(this: Phaser.Scene & { _startGame: (u: any) => void; time: Phaser.Time.Clock }) {
    const W = C.CANVAS_W, H = C.CANVAS_H;
    (this as any).add.rectangle(W / 2, H / 2, W, H, PAL.bg);
    (this as any).add.text(W / 2, H / 2 - 20, 'QUORIDOR', {
      fontSize: '36px', fontFamily: 'monospace', color: '#e0e0e0', letterSpacing: 8,
    }).setOrigin(0.5);
    (this as any).add.text(W / 2, H / 2 + 20, 'Loading...', {
      fontSize: '14px', fontFamily: 'monospace', color: '#64b5f6',
    }).setOrigin(0.5);

    let started = false;
    const start = (user: any) => {
      if (started) return;
      started = true;
      this._startGame(user);
    };

    window.addEventListener('userSignedIn', (e: Event) => start((e as CustomEvent).detail), { once: true });

    const user = getCurrentUser();
    if (user) {
      (this as any).time.delayedCall(300, () => start(user));
      return;
    }

    window.setTimeout(() => {
      if (!started) {
        const guest = { uid: 'guest_' + Math.random().toString(36).slice(2), displayName: 'Guest', photoURL: '', isAnonymous: true };
        window._currentUser = guest;
        start(guest);
      }
    }, 5000);
  }

  _startGame(user: any) {
    window._currentUser = user;
    (this as any).scene.start('MainMenuScene');
  }
}
