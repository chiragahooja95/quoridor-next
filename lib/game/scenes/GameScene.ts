// @ts-nocheck
import { C, PAL, cx, cy, cellOriginX, cellOriginY } from '../constants';
import { GameState, Wall, initialState, rebuildWallIndex, getValidMoves, isWallPlacementValid, applyPawnMove, applyWallPlacement } from '../game-logic';
import { generateAiMove } from '../ai';
import { recordGameResult } from '../../auth';

export class GameScene extends (globalThis.Phaser?.Scene ?? class {}) {
  constructor() { super('GameScene'); }

  init(data) {
    this.gameMode    = data.mode       || 'vsAI';   // 'vsAI' | 'online'
    this.difficulty  = data.difficulty || 'medium'; // 'easy' | 'medium' | 'hard'
    this.roomCode    = data.roomCode   || null;
    this.playerSlot  = data.playerSlot || 'A';      // 'A' | 'B' (online only)
    this._unsubGame  = null;
    this._rtdbGame   = null;  // latest RTDB snapshot (online mode)
    this.animating   = false;
    this._pendingWall = null;  // mobile two-tap: first tap previews, second confirms
    this._lastOpponentCell = null;
    this._aiThinkTimer = null;
    this._aiPulseTween = null;
    this._gameStartTime = Date.now();
  }

  create() {
    // Hide HTML menu when game starts
    if (window.hideMenu) window.hideMenu();

    const W = C.CANVAS_W, H = C.CANVAS_H;
    this.add.rectangle(W / 2, H / 2, W, H, PAL.bg);

    if (this.gameMode === 'vsAI') {
      this.state = initialState();
      rebuildWallIndex(this.state);
      this._setup();
    } else {
      // Online: show waiting screen, then subscribe
      this._showOnlineWaiting();
      this._subscribeOnline();
    }

    this._setupKeyboard();
  }

  // ── Board setup ─────────────────────────────────────────────────────────────
  _setup() {
    this._createGrid();
    this._createUI();
    this._createPawns();

    this.highlightGfx = this.add.graphics().setDepth(3);
    this.wallGfx      = this.add.graphics().setDepth(2);
    this.previewGfx   = this.add.graphics().setDepth(3);

    this._createInteractiveZones();
    this._redrawHighlights();
    this._redrawWalls();
    this._updateUI();
  }

  // ── Grid ────────────────────────────────────────────────────────────────────
  _createGrid() {
    const g = this.add.graphics().setDepth(1);

    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const x = cellOriginX(c), y = cellOriginY(r);
        const w = C.CELL_DRAW, h = C.CELL_DRAW;
        // Cell fill — goal rows get subtle tint
        if (r === 0) {
          g.fillStyle(0x1a1f2e, 1);
        } else if (r === 4) {
          g.fillStyle(0x0f1e2e, 1);
        } else {
          g.fillStyle(PAL.cell, 1);
        }
        g.fillRect(x, y, w, h);
        // Top-left highlights
        g.fillStyle(PAL.cellBorder, 0.4);
        g.fillRect(x, y, w, 1);
        g.fillRect(x, y, 1, h);
        // Bottom-right shadows
        g.fillStyle(0x060d14, 0.6);
        g.fillRect(x, y + h - 1, w, 1);
        g.fillRect(x + w - 1, y, 1, h);
      }
    }

    // Goal row accent borders — human goal is row 0 (top), AI goal is row 4 (bottom)
    g.lineStyle(2, PAL.human, 0.4);
    g.strokeRect(cellOriginX(0) - 1, cellOriginY(0) - 1, C.CELL * 5 - C.WALL_GAP + 2, C.CELL_DRAW + 2);
    g.lineStyle(2, PAL.ai, 0.4);
    g.strokeRect(cellOriginX(0) - 1, cellOriginY(4) - 1, C.CELL * 5 - C.WALL_GAP + 2, C.CELL_DRAW + 2);

    // Board outer border
    const bx = C.BOARD_OFFSET_X - 4, by = C.BOARD_OFFSET_Y - 4;
    const bs = C.GRID_N * C.CELL + 8;
    g.lineStyle(1, 0x1e3a5f, 1);
    g.strokeRect(bx - 1, by - 1, bs + 2, bs + 2);
    g.lineStyle(1, 0x0a1520, 1);
    g.strokeRect(bx, by, bs, bs);

    // "GOAL" labels on the side of each goal row
    const goalLabelStyle = { fontSize: '8px', fontFamily: 'monospace', letterSpacing: 1 };
    this.add.text(C.BOARD_OFFSET_X - 6, cy(0), '▲\nGOAL', {
      ...goalLabelStyle, color: '#1565c0', align: 'center',
    }).setOrigin(1, 0.5).setDepth(1);
    this.add.text(C.BOARD_OFFSET_X - 6, cy(4), '▼\nGOAL', {
      ...goalLabelStyle, color: '#b71c1c', align: 'center',
    }).setOrigin(1, 0.5).setDepth(1);
  }

  // ── Pawns ───────────────────────────────────────────────────────────────────
  _createPawns() {
    this.humanShadow = this.add.graphics().setDepth(4);
    this.aiShadow    = this.add.graphics().setDepth(4);
    this.humanPawn   = this.add.graphics().setDepth(5);
    this.aiPawn      = this.add.graphics().setDepth(5);

    const humanColor = PAL.human;
    const aiColor    = this.gameMode === 'online' ? PAL.ai : PAL.ai;
    this._drawPawn(this.humanShadow, this.humanPawn, this.state.human, humanColor);
    this._drawPawn(this.aiShadow,    this.aiPawn,    this.state.ai,    aiColor);

    // Labels
    const humanLabel = this.gameMode === 'online'
      ? (this.playerSlot === 'A' ? getCurrentUser()?.displayName || 'You' : this._opponentName || 'Opponent')
      : 'YOU';
    const aiLabel = this.gameMode === 'online'
      ? (this.playerSlot === 'B' ? getCurrentUser()?.displayName || 'You' : this._opponentName || 'Opponent')
      : 'AI';

    this.humanLabel = this.add.text(cx(this.state.human.col), cy(this.state.human.row) + 26,
      humanLabel, { fontSize: '9px', fontFamily: 'monospace', color: '#64b5f6' }
    ).setOrigin(0.5).setDepth(5);
    this.aiLabel = this.add.text(cx(this.state.ai.col), cy(this.state.ai.row) + 26,
      aiLabel, { fontSize: '9px', fontFamily: 'monospace', color: '#ef9a9a' }
    ).setOrigin(0.5).setDepth(5);
  }

  _drawPawn(shadow, gfx, pos, color) {
    const x = cx(pos.col), y = cy(pos.row);
    shadow.clear();
    shadow.fillStyle(0x000000, 0.3);
    shadow.fillEllipse(x + 3, y + 5, 34, 14);
    gfx.clear();
    gfx.fillStyle(0xffffff, 0.12);
    gfx.fillCircle(x, y, 20);
    gfx.fillStyle(color, 1);
    gfx.fillCircle(x, y, 18);
    gfx.fillStyle(0xffffff, 0.28);
    gfx.fillCircle(x - 5, y - 5, 7);
  }

  _movePawn(player, dest, onDone) {
    this.animating = true;
    const gfx    = player === 'human' ? this.humanPawn   : this.aiPawn;
    const shadow = player === 'human' ? this.humanShadow : this.aiShadow;
    const label  = player === 'human' ? this.humanLabel  : this.aiLabel;
    const color  = player === 'human' ? PAL.human        : PAL.ai;
    const tx = cx(dest.col), ty = cy(dest.row);
    const obj = { x: cx(this.state[player].col), y: cy(this.state[player].row) };

    this.tweens.add({
      targets: obj, x: tx, y: ty, duration: 200, ease: 'Cubic.easeOut',
      onUpdate: () => {
        shadow.clear();
        shadow.fillStyle(0x000000, 0.3);
        shadow.fillEllipse(obj.x + 3, obj.y + 5, 34, 14);
        gfx.clear();
        gfx.fillStyle(0xffffff, 0.12);
        gfx.fillCircle(obj.x, obj.y, 20);
        gfx.fillStyle(color, 1);
        gfx.fillCircle(obj.x, obj.y, 18);
        gfx.fillStyle(0xffffff, 0.28);
        gfx.fillCircle(obj.x - 5, obj.y - 5, 7);
        label.setPosition(obj.x, obj.y + 26);
      },
      onComplete: () => {
        this.animating = false;
        if (onDone) onDone();
      },
    });
    this.tweens.add({ targets: label, x: tx, y: ty + 26, duration: 200, ease: 'Cubic.easeOut' });
  }

  _redrawPawnAtState(player) {
    const gfx    = player === 'human' ? this.humanPawn   : this.aiPawn;
    const shadow = player === 'human' ? this.humanShadow : this.aiShadow;
    const color  = player === 'human' ? PAL.human        : PAL.ai;
    this._drawPawn(shadow, gfx, this.state[player], color);
    const label = player === 'human' ? this.humanLabel : this.aiLabel;
    label.setPosition(cx(this.state[player].col), cy(this.state[player].row) + 26);
  }

  // ── UI ──────────────────────────────────────────────────────────────────────
  _createUI() {
    const W = C.CANVAS_W, H = C.CANVAS_H;

    // Separator lines
    const lg = this.add.graphics().setDepth(6);
    lg.lineStyle(1, 0x1e3a5f, 1);
    lg.lineBetween(0, 90, W, 90);
    lg.lineBetween(0, H - 54, W, H - 54);

    // ── Top bar: AI player (opponent) ───────────────────────────────────────
    const aiName = this.gameMode === 'online'
      ? (this.playerSlot === 'B' ? getCurrentUser()?.displayName || 'You' : this._opponentName || 'Opponent')
      : 'AI';
    this.add.circle(20, 26, 7, PAL.ai).setDepth(6);
    this.add.text(34, 26, aiName.toUpperCase(), {
      fontSize: '11px', fontFamily: 'monospace', color: '#ef9a9a', fontStyle: 'bold',
    }).setOrigin(0, 0.5).setDepth(6);

    // AI wall pips
    this.aiWallPips = this.add.text(34, 42, this._wallPips(5, PAL.ai), {
      fontSize: '11px', fontFamily: 'monospace', color: '#ef5350',
    }).setOrigin(0, 0.5).setDepth(6);

    // ── Turn indicator (centered, top) ───────────────────────────────────────
    this.turnDot = this.add.circle(W / 2 - 58, 46, 5, PAL.human).setDepth(6);
    this.turnText = this.add.text(W / 2 - 47, 46, 'YOUR TURN', {
      fontSize: '12px', fontFamily: 'monospace', color: '#ffd54f', fontStyle: 'bold',
    }).setOrigin(0, 0.5).setDepth(6);

    // ── Bottom hint (centered) ───────────────────────────────────────────────
    this.add.text(W / 2, H - 26, 'tap cell · tap gap to wall', {
      fontSize: '10px', fontFamily: 'monospace', color: '#1e3a5f', letterSpacing: 1,
    }).setOrigin(0.5).setDepth(6);

    // ── Bottom bar: human player ─────────────────────────────────────────────
    const humanName = this.gameMode === 'online'
      ? (this.playerSlot === 'A' ? getCurrentUser()?.displayName || 'You' : this._opponentName || 'Opponent')
      : (window._currentUser?.displayName || 'YOU');
    this.add.circle(20, H - 38, 7, PAL.human).setDepth(6);
    this.add.text(34, H - 38, humanName.toUpperCase(), {
      fontSize: '11px', fontFamily: 'monospace', color: '#64b5f6', fontStyle: 'bold',
    }).setOrigin(0, 0.5).setDepth(6);

    this.humanWallPips = this.add.text(34, H - 22, this._wallPips(5, PAL.human), {
      fontSize: '11px', fontFamily: 'monospace', color: '#42a5f5',
    }).setOrigin(0, 0.5).setDepth(6);

    // ── Back button (top-left) ───────────────────────────────────────────────
    const back = this.add.text(14, 16, '‹ Menu', {
      fontSize: '11px', fontFamily: 'monospace', color: '#263238',
    }).setInteractive({ useHandCursor: true }).setDepth(6);
    back.on('pointerover', () => back.setColor('#546e7a'));
    back.on('pointerout',  () => back.setColor('#263238'));
    back.on('pointerdown', () => {
      this._cleanup();
      if (window.showMenu) window.showMenu();
      this.scene.stop();
    });

    // Difficulty badge (vsAI)
    if (this.gameMode === 'vsAI') {
      const diffColor = { easy: '#43a047', medium: '#ffa000', hard: '#e53935' }[this.difficulty] || '#546e7a';
      this.add.text(W - 14, 16, this.difficulty.toUpperCase(), {
        fontSize: '10px', fontFamily: 'monospace', color: diffColor,
      }).setOrigin(1, 0).setDepth(6);
    }

    // Online: opponent info at top-right
    if (this.gameMode === 'online') {
      this.opponentText = this.add.text(W - 14, 16, 'Connecting...', {
        fontSize: '10px', fontFamily: 'monospace', color: '#546e7a',
      }).setOrigin(1, 0).setDepth(6);
    }
  }

  _wallPips(count, color) {
    // Returns a string of filled/empty wall pips based on remaining count
    const filled = '■'.repeat(count);
    const empty  = '□'.repeat(5 - count);
    return filled + empty;
  }

  _wallPipsColor(count, isHuman) {
    if (count === 0) return '#e53935';
    return isHuman ? '#42a5f5' : '#ef5350';
  }

  _updateUI() {
    const s = this.state;
    const W = C.CANVAS_W, H = C.CANVAS_H;
    const isMyTurn = this._isMyTurn();

    this.turnDot.setFillStyle(isMyTurn ? PAL.human : PAL.ai);
    if (isMyTurn) {
      this._stopAiThinkingAnim();
      this.turnText.setText('YOUR TURN').setColor('#ffd54f');
    } else {
      this.turnText.setText(this.gameMode === 'online' ? 'THEIR TURN' : 'AI THINKING').setColor('#ef9a9a');
      this._startAiThinkingAnim();
    }

    // Wall pips
    this.humanWallPips.setText(this._wallPips(s.humanWallsLeft, PAL.human))
      .setColor(this._wallPipsColor(s.humanWallsLeft, true));
    this.aiWallPips.setText(this._wallPips(s.aiWallsLeft, PAL.ai))
      .setColor(this._wallPipsColor(s.aiWallsLeft, false));

    // Online: opponent name
    if (this.opponentText && this._rtdbGame) {
      const oppName = this.playerSlot === 'A' ? this._rtdbGame.playerBName : this._rtdbGame.playerAName;
      this.opponentText.setText(oppName || 'Opponent');
    }
  }

  _isMyTurn() {
    if (this.gameMode === 'vsAI') return this.state.turn === 'human';
    if (!this._rtdbGame) return false;
    return this._rtdbGame.turn === this.playerSlot;
  }

  // ── Highlights ───────────────────────────────────────────────────────────────
  _redrawHighlights() {
    this.highlightGfx.clear();
    if (!this._isMyTurn() || this.state.phase !== 'playing') return;

    const moves = getValidMoves(this.state);
    this._validMoves = moves;
    for (const m of moves) {
      const x = cellOriginX(m.col), y = cellOriginY(m.row);
      this.highlightGfx.fillStyle(PAL.highlight, 0.12);
      this.highlightGfx.fillRect(x, y, C.CELL_DRAW, C.CELL_DRAW);
      this.highlightGfx.lineStyle(1.5, PAL.highlight, 0.7);
      this.highlightGfx.strokeRect(x + 1, y + 1, C.CELL_DRAW - 2, C.CELL_DRAW - 2);
      const mx = x + C.CELL_DRAW / 2, my = y + C.CELL_DRAW / 2;
      this.highlightGfx.fillStyle(PAL.highlight, 0.5);
      this.highlightGfx.fillCircle(mx, my, 4);
    }

    // Last opponent move tint
    if (this._lastOpponentCell) {
      const { row, col } = this._lastOpponentCell;
      this.highlightGfx.fillStyle(PAL.ai, 0.15);
      this.highlightGfx.fillRect(cellOriginX(col), cellOriginY(row), C.CELL_DRAW, C.CELL_DRAW);
    }
  }

  // ── Walls ────────────────────────────────────────────────────────────────────
  _redrawWalls() {
    this.wallGfx.clear();
    const all = [...this.state.humanWalls, ...this.state.aiWalls];
    for (const w of all) {
      const byHuman = this.state.humanWalls.includes(w);
      this._drawWall(this.wallGfx, w, byHuman ? PAL.humanWall : PAL.aiWall, 1);
    }
  }

  _drawWall(gfx, wall, color, alpha) {
    const { row: r, col: c, orientation: o } = wall;
    const R = C.WALL_THICK / 2;
    gfx.fillStyle(color, alpha);
    if (o === 'H') {
      const x = cellOriginX(c), y = C.BOARD_OFFSET_Y + (r + 1) * C.CELL - R;
      const w = C.CELL * 2 - C.WALL_GAP;
      gfx.fillRect(x + R, y, w - R * 2, C.WALL_THICK);
      gfx.fillCircle(x + R, y + R, R);
      gfx.fillCircle(x + w - R, y + R, R);
    } else {
      const x = C.BOARD_OFFSET_X + (c + 1) * C.CELL - R;
      const y = cellOriginY(r);
      const h = C.CELL * 2 - C.WALL_GAP;
      gfx.fillRect(x, y + R, C.WALL_THICK, h - R * 2);
      gfx.fillCircle(x + R, y + R, R);
      gfx.fillCircle(x + R, y + h - R, R);
    }
  }

  _snapEffect(wall) {
    const g = this.add.graphics().setDepth(12);
    this._drawWall(g, wall, 0xffffff, 1);
    this.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
  }

  // ── Interactive zones ────────────────────────────────────────────────────────
  _createInteractiveZones() {
    this._cellZones = [];
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const zone = this.add.rectangle(cx(c), cy(r), C.CELL_DRAW, C.CELL_DRAW, 0, 0)
          .setDepth(8).setInteractive({ useHandCursor: true });
        zone.on('pointerdown', () => this._handleCellClick(r, c));
        zone.on('pointerover', () => this._handleCellHover(r, c));
        zone.on('pointerout',  () => this.previewGfx.clear());
        this._cellZones.push(zone);
      }
    }

    this._hWallZones = [];
    this._vWallZones = [];
    const zoneSize = Math.max(C.WALL_GAP * 4, 28);

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const zx = C.BOARD_OFFSET_X + (c + 1) * C.CELL;
        const zy = C.BOARD_OFFSET_Y + (r + 1) * C.CELL;

        const hz = this.add.rectangle(zx, zy, C.CELL * 2 - C.WALL_GAP, zoneSize, 0, 0)
          .setDepth(9).setInteractive({ useHandCursor: true });
        hz.on('pointerdown', () => this._handleWallClick('H', r, c));
        hz.on('pointerover', () => this._handleWallHover('H', r, c));
        hz.on('pointerout',  () => this.previewGfx.clear());
        this._hWallZones.push(hz);

        const vz = this.add.rectangle(zx, zy, zoneSize, C.CELL * 2 - C.WALL_GAP, 0, 0)
          .setDepth(9).setInteractive({ useHandCursor: true });
        vz.on('pointerdown', () => this._handleWallClick('V', r, c));
        vz.on('pointerover', () => this._handleWallHover('V', r, c));
        vz.on('pointerout',  () => this.previewGfx.clear());
        this._vWallZones.push(vz);
      }
    }
  }

  // ── Keyboard ─────────────────────────────────────────────────────────────────
  _setupKeyboard() {
    this.input.keyboard.on('keydown-ESC', () => { this._cleanup(); this.scene.start('MainMenuScene'); });
  }

  // ── Input handlers ────────────────────────────────────────────────────────────
  _handleCellClick(r, c) {
    if (this.animating || !this._isMyTurn() || this.state.phase !== 'playing') return;
    this._pendingWall = null;
    this.previewGfx.clear();
    const moves = this._validMoves || getValidMoves(this.state);
    const valid = moves.find(m => m.row === r && m.col === c);
    if (!valid) { this._shakeInvalid(); return; }
    this._doHumanMove({ type: 'move', pos: valid });
  }

  _handleCellHover(r, c) {
    if (!this._isMyTurn()) return;
    this.previewGfx.clear();
    const moves = this._validMoves || getValidMoves(this.state);
    if (moves.find(m => m.row === r && m.col === c)) {
      this.previewGfx.fillStyle(PAL.highlight, 0.5);
      this.previewGfx.fillRect(cellOriginX(c), cellOriginY(r), C.CELL_DRAW, C.CELL_DRAW);
    }
  }

  _handleWallClick(orientation, r, c) {
    if (this.animating || !this._isMyTurn() || this.state.phase !== 'playing') return;
    const wall = { row: r, col: c, orientation };
    const isMobile = !this.sys.game.device.os.desktop;

    if (isMobile) {
      const p = this._pendingWall;
      if (p && p.row === r && p.col === c && p.orientation === orientation) {
        this._pendingWall = null;
        this._placeWall(wall);
      } else {
        this._pendingWall = wall;
        this.previewGfx.clear();
        const valid = isWallPlacementValid(wall, this.state);
        this._drawWall(this.previewGfx, wall, valid ? PAL.wallPreview : PAL.wallInvalid, 0.6);
      }
    } else {
      this._placeWall(wall);
    }
  }

  _handleWallHover(orientation, r, c) {
    if (!this._isMyTurn()) return;
    this.previewGfx.clear();
    const wall = { row: r, col: c, orientation };
    const valid = isWallPlacementValid(wall, this.state);
    this._drawWall(this.previewGfx, wall, valid ? PAL.wallPreview : PAL.wallInvalid, 0.42);
  }

  _placeWall(wall) {
    if (!isWallPlacementValid(wall, this.state)) {
      this.previewGfx.clear();
      this._drawWall(this.previewGfx, wall, PAL.wallInvalid, 0.7);
      this.time.delayedCall(300, () => this.previewGfx.clear());
      return;
    }
    this._doHumanMove({ type: 'wall', wall });
  }

  // ── Move execution ────────────────────────────────────────────────────────────
  _doHumanMove(action) {
    if (this.gameMode === 'vsAI') {
      this._applyLocalAction(action, 'human');
    } else {
      this._submitOnlineMove(action);
    }
  }

  _applyLocalAction(action, player) {
    if (action.type === 'move') {
      const dest = action.pos;
      this._movePawn(player, dest, () => {
        applyPawnMove(this.state, dest);
        this._redrawPawnAtState(player);
        this._afterLocalTurn(player, dest);
      });
    } else {
      applyWallPlacement(this.state, action.wall);
      this.previewGfx.clear();
      this._snapEffect(action.wall);
      this._redrawWalls();
      this._updateUI();
      this._redrawHighlights();
      this._afterLocalTurn(player, null);
    }
  }

  _afterLocalTurn(player, movedTo) {
    if (player === 'ai' && movedTo) this._lastOpponentCell = movedTo;
    if (this.state.phase !== 'playing') { this._showGameOver(); return; }
    this._updateUI();
    this._redrawHighlights();
    if (this.state.turn === 'ai') {
      this.time.delayedCall(450, () => this._doAiTurn());
    }
  }

  _doAiTurn() {
    if (this.state.phase !== 'playing') return;
    const decision = generateAiMove(this.state, this.difficulty);
    if (decision.type === 'wall') {
      applyWallPlacement(this.state, decision.wall);
      this._snapEffect(decision.wall);
      this._redrawWalls();
      this._afterLocalTurn('ai', null);
    } else {
      const dest = decision.pos;
      this._movePawn('ai', dest, () => {
        applyPawnMove(this.state, dest);
        this._redrawPawnAtState('ai');
        this._afterLocalTurn('ai', dest);
      });
    }
  }

  _shakeInvalid() {
    const pos = this.state.human;
    const baseX = cx(pos.col), baseY = cy(pos.row);
    const obj = { x: baseX };
    this.tweens.add({
      targets: obj, x: { from: baseX - 7, to: baseX + 7 },
      duration: 55, yoyo: true, repeat: 2, ease: 'Sine.easeInOut',
      onUpdate: () => {
        this.humanPawn.clear();
        this.humanPawn.fillStyle(PAL.highlightBad, 1);
        this.humanPawn.fillCircle(obj.x, baseY, 18);
      },
      onComplete: () => this._redrawPawnAtState('human'),
    });
  }

  // ── AI thinking animation ─────────────────────────────────────────────────────
  _startAiThinkingAnim() {
    if (this._aiDotTimer) return;
    let n = 0;
    this._aiDotTimer = this.time.addEvent({
      delay: 350, repeat: -1,
      callback: () => {
        n = (n + 1) % 4;
        const label = this.gameMode === 'online' ? 'THEIR TURN' : 'AI THINKING';
        this.turnText.setText(label + '.'.repeat(n));
      }
    });
    this._aiPulseTween = this.tweens.add({
      targets: this.turnDot, scaleX: 1.5, scaleY: 1.5, alpha: 0.5,
      duration: 380, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
    });
  }

  _stopAiThinkingAnim() {
    if (this._aiDotTimer)  { this._aiDotTimer.remove(); this._aiDotTimer = null; }
    if (this._aiPulseTween){ this._aiPulseTween.stop(); this._aiPulseTween = null; }
    this.turnDot.setScale(1).setAlpha(1);
  }

  // ── Online multiplayer ────────────────────────────────────────────────────────
  _showOnlineWaiting() {
    const W = C.CANVAS_W, H = C.CANVAS_H;
    this._waitText = this.add.text(W / 2, H / 2 - 20, 'Connecting...', {
      fontSize: '18px', fontFamily: 'monospace', color: '#64b5f6',
    }).setOrigin(0.5).setDepth(20);
    this._waitSub  = this.add.text(W / 2, H / 2 + 16, '', {
      fontSize: '13px', fontFamily: 'monospace', color: '#546e7a',
    }).setOrigin(0.5).setDepth(20);

    const back = this.add.text(16, 16, '←', {
      fontSize: '18px', fontFamily: 'monospace', color: '#546e7a',
    }).setInteractive({ useHandCursor: true }).setDepth(20);
    back.on('pointerdown', () => { this._cleanup(); this.scene.start('LobbyScene', { mode: 'online' }); });
  }

  _subscribeOnline() {
    this._unsubGame = subscribeToGame(this.roomCode, (game) => {
      if (!game) return;
      this._rtdbGame = game;
      this._onOnlineGameUpdate(game);
    });
  }

  _onOnlineGameUpdate(game) {
    if (game.status === 'waiting') {
      if (this._waitText) this._waitText.setText('Waiting for opponent...');
      return;
    }

    // First active update — build the board
    if (!this._boardBuilt && game.status === 'active') {
      this._boardBuilt = true;
      if (this._waitText) { this._waitText.destroy(); this._waitText = null; }
      if (this._waitSub)  { this._waitSub.destroy();  this._waitSub = null; }

      // Derive local state from RTDB
      this.state = rtdbToLocalState(game, this.playerSlot);
      rebuildWallIndex(this.state);
      this._opponentName = this.playerSlot === 'A' ? game.playerBName : game.playerAName;
      this._setup();
      return;
    }

    if (!this._boardBuilt) return;

    // Ongoing update: sync state
    const prevState = JSON.parse(JSON.stringify(this.state));
    this.state = rtdbToLocalState(game, this.playerSlot);
    rebuildWallIndex(this.state);

    // Detect what changed and animate
    const humanMoved = prevState.human.row !== this.state.human.row || prevState.human.col !== this.state.human.col;
    const aiMoved    = prevState.ai.row    !== this.state.ai.row    || prevState.ai.col    !== this.state.ai.col;
    const wallAdded  = this.state.humanWalls.length + this.state.aiWalls.length >
                       prevState.humanWalls.length  + prevState.aiWalls.length;

    if (wallAdded) {
      const allNew  = [...this.state.humanWalls, ...this.state.aiWalls];
      const allPrev = [...prevState.humanWalls, ...prevState.aiWalls];
      const newWall = allNew.find(w => !allPrev.some(p => p.row===w.row && p.col===w.col && p.orientation===w.orientation));
      if (newWall) this._snapEffect(newWall);
    }

    if (humanMoved && this._isMyTurn()) {
      // This was our move — already animated
    } else if (aiMoved) {
      this._lastOpponentCell = { ...this.state.ai };
      this._movePawn('ai', this.state.ai, () => {
        this._redrawPawnAtState('ai');
        this._redrawHighlights();
        this._updateUI();
      });
    } else if (humanMoved) {
      this._movePawn('human', this.state.human, () => {
        this._redrawPawnAtState('human');
        this._redrawHighlights();
        this._updateUI();
      });
    }

    this._redrawWalls();
    this._updateUI();
    this._redrawHighlights();

    if (game.status === 'finished' || game.status === 'abandoned') {
      this.time.delayedCall(300, () => this._showOnlineGameOver(game));
    }
  }

  async _submitOnlineMove(action) {
    if (!this._rtdbGame || !this.roomCode) return;
    this.animating = true;
    try {
      const gameRef = fbRtdb.ref(`games/${this.roomCode}`);
      if (action.type === 'move') {
        await submitMove(gameRef, this._rtdbGame, { type: 'pawn', position: action.pos }, this.playerSlot);
      } else {
        const w = action.wall;
        // Include slot in key for wall attribution: "r_c_O_SLOT"
        const wallKey = `${w.row}_${w.col}_${w.orientation}_${this.playerSlot}`;
        await submitMove(gameRef, this._rtdbGame, { type: 'wall', wallKey }, this.playerSlot);
      }
    } catch (e) {
      console.error('Move failed:', e);
    }
    this.animating = false;
  }

  // ── Game over ────────────────────────────────────────────────────────────────
  _showGameOver() {
    const won = this.state.phase === 'human_wins';
    this._showGameOverPanel(won ? 'YOU WIN!' : 'AI WINS', won);

    // Record stats
    if (this.gameMode === 'vsAI') {
      const user = getCurrentUser();
      if (user && user.uid && !user.isAnonymous) {
        const durationSec = Math.round((Date.now() - this._gameStartTime) / 1000);
        const moveCount = (this.state.humanWalls.length + this.state.aiWalls.length +
          (4 - this.state.human.row) + (4 - this.state.ai.row));
        fbDb.collection('users').doc(user.uid).update({
          totalGames: firebase.firestore.FieldValue.increment(1),
          wins:       firebase.firestore.FieldValue.increment(won ? 1 : 0),
          losses:     firebase.firestore.FieldValue.increment(won ? 0 : 1),
        }).catch(() => {});
      }
    }
  }

  _showOnlineGameOver(game) {
    const user = getCurrentUser();
    const myUid = user?.uid;
    const won   = game.winner === myUid;
    const abandoned = game.status === 'abandoned';
    const title = abandoned ? (won ? 'OPPONENT LEFT' : 'YOU LEFT')
                            : (won ? 'YOU WIN!' : 'YOU LOSE');
    this._showGameOverPanel(title, won);

    // Record ELO
    if (myUid && game.playerA && game.playerB && game.status === 'finished') {
      const opUid = myUid === game.playerA ? game.playerB : game.playerA;
      fbDb.collection('users').doc(myUid).get().then(mySnap => {
        fbDb.collection('users').doc(opUid).get().then(opSnap => {
          if (mySnap.exists && opSnap.exists) {
            const myElo = mySnap.data().elo;
            const opElo = opSnap.data().elo;
            const durationSec = Math.round((Date.now() - this._gameStartTime) / 1000);
            recordMatchResult(myUid, opUid, game.winner, {
              eloA: myUid === game.playerA ? myElo : opElo,
              eloB: myUid === game.playerB ? myElo : opElo,
              moveCount: game.moveCount || 0,
              durationSec,
            }).catch(() => {});
          }
        });
      });
    }
  }

  _showGameOverPanel(title, won) {
    const W = C.CANVAS_W, H = C.CANVAS_H;
    const panel = this.add.rectangle(W / 2, H / 2, 300, 160, PAL.panel, 0.96)
      .setStrokeStyle(1, PAL.panelBorder).setDepth(20);
    this.tweens.add({ targets: panel, y: { from: H / 2 - 40, to: H / 2 }, duration: 280, ease: 'Back.easeOut' });

    const titleTxt = this.add.text(W / 2, H / 2 - 30, title, {
      fontSize: '30px', fontFamily: 'monospace',
      color: won ? '#ffd54f' : '#ef5350', fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(21);

    const subTxt = this.add.text(W / 2, H / 2 + 8, won ? 'Reached the other side!' : 'Better luck next time.', {
      fontSize: '13px', fontFamily: 'monospace', color: '#90a4ae',
    }).setOrigin(0.5).setDepth(21);

    const btn = this.add.rectangle(W / 2, H / 2 + 50, 140, 34, 0x1565c0)
      .setStrokeStyle(1, 0x1976d2).setDepth(21).setInteractive({ useHandCursor: true });
    const btnT = this.add.text(W / 2, H / 2 + 50, 'PLAY AGAIN', {
      fontSize: '13px', fontFamily: 'monospace', color: '#e0e0e0', letterSpacing: 2,
    }).setOrigin(0.5).setDepth(22);

    btn.on('pointerover', () => btn.setFillStyle(0x1976d2));
    btn.on('pointerout',  () => btn.setFillStyle(0x1565c0));
    btn.on('pointerdown', () => { this._cleanup(); this.scene.restart(); });

    const menuBtn = this.add.text(W / 2, H / 2 + 76, 'Main Menu', {
      fontSize: '12px', fontFamily: 'monospace', color: '#546e7a',
    }).setOrigin(0.5).setDepth(22).setInteractive({ useHandCursor: true });
    menuBtn.on('pointerdown', () => {
      this._cleanup();
      if (window.showMenu) window.showMenu();
      this.scene.stop();
    });

    [titleTxt, subTxt, btn, btnT, menuBtn].forEach(obj => {
      this.tweens.add({ targets: obj, y: { from: obj.y - 30, to: obj.y }, duration: 280, ease: 'Back.easeOut' });
    });
  }

  // ── Cleanup ───────────────────────────────────────────────────────────────────
  _cleanup() {
    this._stopAiThinkingAnim();
    if (this._unsubGame) { this._unsubGame(); this._unsubGame = null; }
  }

  shutdown() { this._cleanup(); }
}
