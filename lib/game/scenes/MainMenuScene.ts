// @ts-nocheck
export class MainMenuScene extends (globalThis.Phaser?.Scene ?? class {}) {
  constructor() { super('MainMenuScene'); }

  create() {
    if (window.showMenu) window.showMenu();
    const user = window._currentUser;
    if (user && window.renderMenuProfile) window.renderMenuProfile(user);
  }
}
