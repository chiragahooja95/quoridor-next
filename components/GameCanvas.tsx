'use client';
import { useEffect, useRef } from 'react';

export default function GameCanvas() {
  const mountedRef = useRef(false);

  useEffect(() => {
    if (mountedRef.current) return;
    mountedRef.current = true;

    let game: any;

    (async () => {
      const Phaser = (await import('phaser')).default;

      // Game modules — import order matters (ai depends on game-logic)
      const constants  = await import('../lib/game/constants');
      const gameLogic  = await import('../lib/game/game-logic');
      const aiModule   = await import('../lib/game/ai');
      const auth       = await import('../lib/auth');

      // Expose to window so Phaser scenes and legacy multiplayer code can access them
      (window as any).C              = constants.C;
      (window as any).PAL            = constants.PAL;
      (window as any).cx             = constants.cx;
      (window as any).cy             = constants.cy;
      (window as any).cellOriginX    = constants.cellOriginX;
      (window as any).cellOriginY    = constants.cellOriginY;
      (window as any).initialState         = gameLogic.initialState;
      (window as any).rebuildWallIndex     = gameLogic.rebuildWallIndex;
      (window as any).getValidMoves        = gameLogic.getValidMoves;
      (window as any).isWallPlacementValid = gameLogic.isWallPlacementValid;
      (window as any).applyPawnMove        = gameLogic.applyPawnMove;
      (window as any).applyWallPlacement   = gameLogic.applyWallPlacement;
      (window as any).checkWinCondition    = gameLogic.checkWinCondition;
      (window as any).generateAiMove       = aiModule.generateAiMove;
      (window as any).getCurrentUser       = auth.getCurrentUser;
      (window as any).recordGameResult     = auth.recordGameResult;
      (window as any).signOut              = auth.signOut;

      const { BootScene }      = await import('../lib/game/scenes/BootScene');
      const { MainMenuScene }  = await import('../lib/game/scenes/MainMenuScene');
      const { LobbyScene }     = await import('../lib/game/scenes/LobbyScene');
      const { GameScene }      = await import('../lib/game/scenes/GameScene');

      const dpr = window.devicePixelRatio || 1;

      game = (window as any).__phaserGame = new Phaser.Game({
        type: Phaser.AUTO,
        width:  constants.C.CANVAS_W,
        height: constants.C.CANVAS_H,
        // @ts-expect-error resolution is valid in Phaser 3 but missing from some type defs
        resolution: dpr,
        backgroundColor: '#0d1b2a',
        scene: [BootScene, MainMenuScene, LobbyScene, GameScene],
        parent: 'game-container',
        scale: {
          mode: Phaser.Scale.FIT,
          autoCenter: Phaser.Scale.CENTER_BOTH,
          min: { width: 280, height: 320 },
          max: { width: 960, height: 1120 },
        },
      });

      // Init auth after game is set up
      await auth.initAuthUI();
    })();

    return () => { game?.destroy(true); };
  }, []);

  return <div id="game-container" style={{ width: '100%', height: '100%' }} />;
}
