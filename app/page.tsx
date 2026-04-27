'use client';
import dynamic from 'next/dynamic';
import { useEffect, useRef } from 'react';
import Menu from '../components/Menu';

// Phaser must not run server-side
const GameCanvas = dynamic(() => import('../components/GameCanvas'), { ssr: false });

export default function Home() {
  const gameRef = useRef<any>(null);

  useEffect(() => {
    let selectedDiff = 'medium';
    (window as any).selectedDiff = selectedDiff;

    (window as any).selectDiff = (diff: string) => {
      selectedDiff = diff;
      (window as any).selectedDiff = diff;
      document.querySelectorAll('.diff-chip').forEach((el: Element) => {
        el.classList.toggle('active', (el as HTMLElement).dataset.diff === diff);
      });
    };

    (window as any).showMenu = () => {
      const autoStart = new URLSearchParams(location.search).get('go');
      if (autoStart) { setTimeout(() => (window as any).startVsAI(autoStart), 200); return; }
      const menu = document.getElementById('menu');
      if (!menu) return;
      menu.classList.remove('hidden');
      menu.querySelectorAll('.anim-item').forEach((el: Element, i: number) => {
        const h = el as HTMLElement;
        h.style.opacity = '0';
        h.style.transform = 'translateY(14px)';
        setTimeout(() => {
          h.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
          h.style.opacity = '1';
          h.style.transform = 'translateY(0)';
        }, 60 + i * 55);
      });
    };

    (window as any).hideMenu = () => document.getElementById('menu')?.classList.add('hidden');

    (window as any).startVsAI = (difficulty: string) => {
      (window as any).hideMenu();
      setTimeout(() => gameRef.current?.scene?.start('GameScene', { mode: 'vsAI', difficulty }), 50);
    };

    (window as any).handleOnlineClick = () => {
      const btn = document.getElementById('btn-online');
      if (!btn?.classList.contains('active')) return;
      (window as any).hideMenu();
      setTimeout(() => gameRef.current?.scene?.start('LobbyScene', { mode: 'online' }), 50);
    };

    (window as any).renderMenuProfile = (user: any) => {
      if (!user) return;
      const nameEl   = document.getElementById('chip-name');
      const avatarEl = document.getElementById('chip-avatar');
      const eloEl    = document.getElementById('chip-elo');
      if (nameEl) nameEl.textContent = user.displayName || 'Guest';
      if (avatarEl) {
        avatarEl.innerHTML = user.photoURL
          ? `<img src="${user.photoURL}" alt="" />`
          : (user.displayName || 'G')[0].toUpperCase();
      }
      if (eloEl) eloEl.textContent = 'ELO ' + (user.elo || 1200);

      const winsEl   = document.getElementById('stat-wins');
      const lossesEl = document.getElementById('stat-losses');
      const streakEl = document.getElementById('stat-streak');
      if (winsEl)   winsEl.textContent   = user.wins   ?? '—';
      if (lossesEl) lossesEl.textContent = user.losses ?? '—';
      if (streakEl) {
        const s = user.streak || 0;
        streakEl.textContent = s === 0 ? '—' : (s > 0 ? '+' + s : String(s));
        streakEl.className = 'stat-num' + (s > 0 ? ' stat-win' : s < 0 ? ' stat-loss' : '');
      }

      if (!user.isAnonymous && !document.getElementById('signout-btn')) {
        const so = document.createElement('button');
        so.id = 'signout-btn';
        so.className = 'signout-btn';
        so.textContent = 'sign out';
        so.onclick = () => (window as any).signOut?.();
        document.body.appendChild(so);
      }
    };

    // Get Phaser game instance once canvas mounts
    const interval = setInterval(() => {
      const instances = (window as any).__phaserGame;
      if (instances) { gameRef.current = instances; clearInterval(interval); }
    }, 200);

    return () => clearInterval(interval);
  }, []);

  return (
    <main>
      <Menu />
      <GameCanvas />
    </main>
  );
}
