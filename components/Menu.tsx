'use client';
import { useEffect } from 'react';

export default function Menu() {
  useEffect(() => {
    // Keyboard shortcut: Enter or Space starts game from menu
    const handler = (e: KeyboardEvent) => {
      const menu = document.getElementById('menu');
      if (!menu?.classList.contains('hidden') && (e.key === 'Enter' || e.key === ' ')) {
        (window as any).startVsAI?.((window as any).selectedDiff || 'medium');
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  return (
    <div id="menu">
      <div className="menu-wrap">

        {/* Header */}
        <div className="menu-header anim-item">
          <div className="menu-logo">QUORIDOR <span className="logo-badge">5×5</span></div>
          <div className="menu-profile-chip" id="profile-chip">
            <div className="chip-avatar" id="chip-avatar">G</div>
            <div className="chip-info">
              <div className="chip-name" id="chip-name">Guest</div>
              <div className="chip-elo" id="chip-elo">ELO —</div>
            </div>
          </div>
        </div>

        {/* Board preview */}
        <div className="board-preview anim-item">
          <svg viewBox="0 0 220 220" xmlns="http://www.w3.org/2000/svg" className="board-svg">
            <defs>
              <linearGradient id="bg-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1a2a3e"/>
                <stop offset="100%" stopColor="#0d1b2a"/>
              </linearGradient>
            </defs>
            <rect width="220" height="220" fill="url(#bg-grad)" rx="10"/>
            <g fill="#1e3a5f" opacity="0.5">
              <rect x="10" y="10" width="38" height="38" rx="3"/><rect x="52" y="10" width="38" height="38" rx="3"/>
              <rect x="94" y="10" width="38" height="38" rx="3"/><rect x="136" y="10" width="38" height="38" rx="3"/>
              <rect x="178" y="10" width="32" height="38" rx="3"/><rect x="10" y="52" width="38" height="38" rx="3"/>
              <rect x="52" y="52" width="38" height="38" rx="3"/><rect x="94" y="52" width="38" height="38" rx="3"/>
              <rect x="136" y="52" width="38" height="38" rx="3"/><rect x="178" y="52" width="32" height="38" rx="3"/>
              <rect x="10" y="94" width="38" height="38" rx="3"/><rect x="52" y="94" width="38" height="38" rx="3"/>
              <rect x="94" y="94" width="38" height="38" rx="3"/><rect x="136" y="94" width="38" height="38" rx="3"/>
              <rect x="178" y="94" width="32" height="38" rx="3"/><rect x="10" y="136" width="38" height="38" rx="3"/>
              <rect x="52" y="136" width="38" height="38" rx="3"/><rect x="94" y="136" width="38" height="38" rx="3"/>
              <rect x="136" y="136" width="38" height="38" rx="3"/><rect x="178" y="136" width="32" height="38" rx="3"/>
              <rect x="10" y="178" width="38" height="32" rx="3"/><rect x="52" y="178" width="38" height="32" rx="3"/>
              <rect x="94" y="178" width="38" height="32" rx="3"/><rect x="136" y="178" width="38" height="32" rx="3"/>
              <rect x="178" y="178" width="32" height="32" rx="3"/>
            </g>
            <rect x="10" y="10" width="200" height="38" rx="3" fill="#42a5f5" opacity="0.08"/>
            <rect x="10" y="178" width="200" height="32" rx="3" fill="#ef5350" opacity="0.08"/>
            <rect x="52" y="87" width="80" height="6" rx="3" fill="#1565c0" opacity="0.8"/>
            <circle cx="113" cy="191" r="13" fill="#42a5f5"/>
            <circle cx="108" cy="186" r="4" fill="white" opacity="0.3"/>
            <circle cx="113" cy="29" r="13" fill="#ef5350"/>
            <circle cx="108" cy="24" r="4" fill="white" opacity="0.3"/>
          </svg>
        </div>

        {/* Stats */}
        <div className="stats-strip anim-item" id="stats-strip">
          <div className="stat-item">
            <div className="stat-num" id="stat-wins">—</div>
            <div className="stat-label">Wins</div>
          </div>
          <div className="stat-divider"></div>
          <div className="stat-item">
            <div className="stat-num" id="stat-losses">—</div>
            <div className="stat-label">Losses</div>
          </div>
          <div className="stat-divider"></div>
          <div className="stat-item">
            <div className="stat-num" id="stat-streak">—</div>
            <div className="stat-label">Streak</div>
          </div>
        </div>

        {/* Difficulty */}
        <div className="diff-chips anim-item" id="diff-chips">
          <button className="diff-chip" data-diff="easy" onClick={() => (window as any).selectDiff?.('easy')}>Easy</button>
          <button className="diff-chip active" data-diff="medium" onClick={() => (window as any).selectDiff?.('medium')}>Medium</button>
          <button className="diff-chip" data-diff="hard" onClick={() => (window as any).selectDiff?.('hard')}>Hard</button>
        </div>

        {/* Play button */}
        <button className="btn-play anim-item" id="btn-play" onClick={() => (window as any).startVsAI?.((window as any).selectedDiff || 'medium')}>
          PLAY VS AI
        </button>

        {/* Secondary cards */}
        <div className="secondary-cards anim-item">
          <button className="sec-card disabled" title="Coming soon">
            <span className="sec-icon">⊞</span>
            <span className="sec-label">Local 2P</span>
            <span className="sec-soon">Soon</span>
          </button>
          <button className="sec-card disabled" id="btn-online" onClick={() => (window as any).handleOnlineClick?.()}>
            <span className="sec-icon">⊕</span>
            <span className="sec-label">Online</span>
            <span className="sec-soon" id="online-badge">Soon</span>
          </button>
        </div>

        <div className="menu-footer anim-item">
          Reach the far row · Block with walls · 5 walls each
        </div>

      </div>
    </div>
  );
}
