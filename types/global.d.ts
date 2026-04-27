declare global {
  interface Window {
    _currentUser: any;
    __phaserGame: any;
    showMenu: () => void;
    hideMenu: () => void;
    startVsAI: (diff: string) => void;
    handleOnlineClick: () => void;
    renderMenuProfile: (user: any) => void;
    selectDiff: (diff: string) => void;
    selectedDiff: string;
    signOut: () => void;
    getCurrentUser: () => any;
    recordGameResult: (won: boolean) => void;
    // game logic globals (for Phaser scenes)
    C: any; PAL: any;
    cx: any; cy: any; cellOriginX: any; cellOriginY: any;
    initialState: any; rebuildWallIndex: any; getValidMoves: any;
    isWallPlacementValid: any; applyPawnMove: any; applyWallPlacement: any;
    checkWinCondition: any; generateAiMove: any;
  }
}
export {};
