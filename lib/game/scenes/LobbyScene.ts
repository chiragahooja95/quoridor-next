// @ts-nocheck
import { C, PAL } from '../constants';
import { getCurrentUser } from '../../auth';

export class LobbyScene extends (globalThis.Phaser?.Scene ?? class {}) {
  constructor() { super('LobbyScene'); }

  init(data) {
    this.mode = data.mode || 'online';
    this._unsubRoom = null;
    this._inQueue   = false;
  }

  create() {
    const W = C.CANVAS_W, H = C.CANVAS_H;
    this.add.rectangle(W / 2, H / 2, W, H, PAL.bg);

    this.add.text(W / 2, 48, 'ONLINE', {
      fontSize: '28px', fontFamily: 'monospace', color: '#e0e0e0', letterSpacing: 6,
    }).setOrigin(0.5);

    // ── Tab bar ───────────────────────────────────────────────────────────────
    this._activeTab = 'quick';
    this._tabContainers = {};
    this._createTabs(W, H);

    // ── Back button ───────────────────────────────────────────────────────────
    const back = this.add.text(20, 20, '← BACK', {
      fontSize: '13px', fontFamily: 'monospace', color: '#546e7a',
    }).setInteractive({ useHandCursor: true });
    back.on('pointerover', () => back.setColor('#90a4ae'));
    back.on('pointerout',  () => back.setColor('#546e7a'));
    back.on('pointerdown', () => { this._cleanup(); this.scene.start('MainMenuScene'); });

    // ── Auto-join from URL ────────────────────────────────────────────────────
    const params = new URLSearchParams(location.search);
    const code   = params.get('room');
    if (code) this._joinByCode(code);
  }

  _createTabs(W, H) {
    const tabs = [
      { id: 'quick',   label: 'QUICK MATCH' },
      { id: 'private', label: 'PRIVATE ROOM' },
    ];

    tabs.forEach((t, i) => {
      const x = W / 4 + i * (W / 2);
      const btn = this.add.rectangle(x, 90, W / 2 - 4, 36, PAL.panel)
        .setInteractive({ useHandCursor: true });
      const txt = this.add.text(x, 90, t.label, {
        fontSize: '12px', fontFamily: 'monospace', color: '#64b5f6', letterSpacing: 2,
      }).setOrigin(0.5);
      btn.on('pointerdown', () => this._switchTab(t.id));
      t._btn = btn; t._txt = txt;
    });
    this._tabDefs = tabs;

    // Content areas
    this._buildQuickTab(W, H);
    this._buildPrivateTab(W, H);
    this._switchTab('quick');
  }

  _switchTab(id) {
    this._activeTab = id;
    this._tabDefs.forEach(t => {
      const active = t.id === id;
      t._btn.setFillStyle(active ? PAL.panelBorder : PAL.panel);
      t._txt.setColor(active ? '#ffffff' : '#64b5f6');
    });
    Object.entries(this._tabContainers).forEach(([key, items]) => {
      items.forEach(obj => obj.setVisible(key === id));
    });
  }

  // ── Quick Match tab ─────────────────────────────────────────────────────────
  _buildQuickTab(W, H) {
    const items = [];

    const statusText = this.add.text(W / 2, 200, 'Find a random opponent online.', {
      fontSize: '14px', fontFamily: 'monospace', color: '#90a4ae', align: 'center', wordWrap: { width: 320 },
    }).setOrigin(0.5).setVisible(false);
    items.push(statusText);
    this._quickStatus = statusText;

    const findBtn = this._makePrimaryBtn(W / 2, 270, 'FIND MATCH', PAL.online);
    items.push(findBtn.bg, findBtn.txt);
    this._findBtn = findBtn;

    findBtn.bg.on('pointerdown', () => this._startMatchmaking());

    const cancelBtn = this.add.text(W / 2, 325, 'Cancel', {
      fontSize: '13px', fontFamily: 'monospace', color: '#546e7a',
    }).setOrigin(0.5).setVisible(false).setInteractive({ useHandCursor: true });
    cancelBtn.on('pointerdown', () => this._cancelMatchmaking());
    items.push(cancelBtn);
    this._cancelBtn = cancelBtn;

    this._tabContainers.quick = items;
  }

  async _startMatchmaking() {
    if (this._inQueue) return;
    this._inQueue = true;
    this._quickStatus.setText('Searching for opponent...').setColor('#ffd54f');
    this._findBtn.bg.disableInteractive();
    this._cancelBtn.setVisible(true);

    // Animated dots
    this._dotCount = 0;
    this._dotTimer = this.time.addEvent({
      delay: 400, repeat: -1,
      callback: () => {
        this._dotCount = (this._dotCount + 1) % 4;
        this._quickStatus.setText('Searching for opponent' + '.'.repeat(this._dotCount));
      }
    });

    try {
      const user = getCurrentUser();
      const result = await joinMatchmakingQueue(user);
      if (this._inQueue) {
        this._cleanup();
        this.scene.start('GameScene', { mode: 'online', roomCode: result.roomCode, playerSlot: result.playerSlot });
      }
    } catch (e) {
      this._inQueue = false;
      this._quickStatus.setText('Error: ' + e.message).setColor('#ef5350');
      this._findBtn.bg.setInteractive({ useHandCursor: true });
    }
  }

  _cancelMatchmaking() {
    this._cleanup();
    this._inQueue = false;
    this._quickStatus.setText('Find a random opponent online.').setColor('#90a4ae');
    this._findBtn.bg.setInteractive({ useHandCursor: true });
    this._cancelBtn.setVisible(false);
    const user = getCurrentUser();
    if (user) leaveMatchmakingQueue(user.uid).catch(() => {});
  }

  // ── Private Room tab ────────────────────────────────────────────────────────
  _buildPrivateTab(W, H) {
    const items = [];

    // Create room
    const createBtn = this._makePrimaryBtn(W / 2, 180, 'CREATE ROOM', PAL.human);
    items.push(createBtn.bg, createBtn.txt);
    createBtn.bg.on('pointerdown', () => this._createRoom());

    this._roomCodeText = this.add.text(W / 2, 235, '', {
      fontSize: '26px', fontFamily: 'monospace', color: '#ffd54f', letterSpacing: 8,
    }).setOrigin(0.5).setVisible(false);
    items.push(this._roomCodeText);

    this._roomLinkText = this.add.text(W / 2, 262, '', {
      fontSize: '10px', fontFamily: 'monospace', color: '#546e7a',
    }).setOrigin(0.5).setVisible(false);
    items.push(this._roomLinkText);

    this._waitingText = this.add.text(W / 2, 285, '', {
      fontSize: '13px', fontFamily: 'monospace', color: '#90a4ae',
    }).setOrigin(0.5).setVisible(false);
    items.push(this._waitingText);

    // Divider
    const div = this.add.rectangle(W / 2, 330, W - 64, 1, 0x2a3f55).setVisible(false);
    items.push(div);

    // Join by code
    const joinLabel = this.add.text(W / 2, 355, 'JOIN WITH CODE', {
      fontSize: '11px', fontFamily: 'monospace', color: '#546e7a', letterSpacing: 3,
    }).setOrigin(0.5).setVisible(false);
    items.push(joinLabel);

    // Code input (DOM element overlay)
    this._codeInputShown = false;
    const joinBtn = this._makePrimaryBtn(W / 2, 400, 'ENTER CODE', 0x7e57c2, 160);
    items.push(joinBtn.bg, joinBtn.txt);
    joinBtn.bg.on('pointerdown', () => this._showCodeInput());

    this._tabContainers.private = items;
  }

  async _createRoom() {
    const user = getCurrentUser();
    try {
      const { code } = await createRoom(user);
      this._roomCodeText.setText(code).setVisible(true);
      const link = `${location.origin}${location.pathname}?room=${code}`;
      this._roomLinkText.setText('Tap to copy link').setVisible(true)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          navigator.clipboard?.writeText(link).catch(() => {});
          this._roomLinkText.setText('Copied!');
        });
      this._waitingText.setText('Waiting for opponent...').setVisible(true);

      // Animate waiting dots
      this._dotCount = 0;
      this._dotTimer = this.time.addEvent({
        delay: 500, repeat: -1,
        callback: () => {
          this._dotCount = (this._dotCount + 1) % 4;
          this._waitingText.setText('Waiting for opponent' + '.'.repeat(this._dotCount));
        }
      });

      this._unsubRoom = subscribeToGame(code, (game) => {
        if (game?.status === 'active') {
          this._cleanup();
          this.scene.start('GameScene', { mode: 'online', roomCode: code, playerSlot: 'A' });
        }
      });
    } catch (e) {
      this._waitingText.setText('Error: ' + e.message).setVisible(true).setColor('#ef5350');
    }
  }

  _showCodeInput() {
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 6;
    input.placeholder = 'ROOM CODE';
    input.style.cssText = `
      position:fixed; top:50%; left:50%; transform:translate(-50%,-50%);
      font:20px monospace; letter-spacing:8px; text-transform:uppercase;
      padding:12px 20px; border:2px solid #7e57c2; border-radius:8px;
      background:#162535; color:#fff; outline:none; text-align:center;
      width:200px; z-index:200;
    `;
    document.body.appendChild(input);
    input.focus();

    const onKey = (e) => {
      if (e.key === 'Enter') { confirm(); }
      if (e.key === 'Escape') { cancel(); }
    };
    const confirm = () => {
      const code = input.value.toUpperCase().trim();
      if (code.length === 6) { cleanup(); this._joinByCode(code); }
    };
    const cancel = () => cleanup();
    const cleanup = () => { input.removeEventListener('keydown', onKey); document.body.removeChild(input); };
    input.addEventListener('keydown', onKey);
    input.addEventListener('blur', () => this.time.delayedCall(200, cancel));
  }

  async _joinByCode(code) {
    const user = getCurrentUser();
    try {
      await joinRoom(code, user);
      this.scene.start('GameScene', { mode: 'online', roomCode: code, playerSlot: 'B' });
    } catch (e) {
      this._roomCodeText.setText('').setVisible(false);
      this._waitingText.setText('Error: ' + e.message).setVisible(true).setColor('#ef5350');
    }
  }

  _makePrimaryBtn(x, y, label, color, width = 200) {
    const bg = this.add.rectangle(x, y, width, 44, color, 0.2)
      .setStrokeStyle(1.5, color).setInteractive({ useHandCursor: true });
    const txt = this.add.text(x, y, label, {
      fontSize: '14px', fontFamily: 'monospace',
      color: '#' + color.toString(16).padStart(6, '0'), letterSpacing: 3,
    }).setOrigin(0.5);
    bg.on('pointerover', () => bg.setFillStyle(color, 0.35));
    bg.on('pointerout',  () => bg.setFillStyle(color, 0.20));
    return { bg, txt };
  }

  _cleanup() {
    if (this._dotTimer)  { this._dotTimer.remove(); this._dotTimer = null; }
    if (this._unsubRoom) { this._unsubRoom(); this._unsubRoom = null; }
  }

  shutdown() { this._cleanup(); }
}
