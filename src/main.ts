import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from './config/game';
import { COLORS } from './view/palette';
import { BootScene } from './scenes/BootScene';
import { PreloadScene } from './scenes/PreloadScene';
import { TitleScene } from './scenes/TitleScene';
import { LoginScene } from './scenes/LoginScene';
import { MenuScene } from './scenes/MenuScene';
import { CampaignScene } from './scenes/CampaignScene';
import { DeckSelectScene } from './scenes/DeckSelectScene';
import { ShopScene } from './scenes/ShopScene';
import { BeachScene } from './scenes/BeachScene';
import { GameScene } from './scenes/GameScene';
import { HudScene } from './scenes/HudScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: COLORS.background,
  pixelArt: true,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.FIT,
    // CSS centers the FIT-scaled canvas (#game uses `display:grid; place-items:center`).
    // Phaser's own CENTER_BOTH would ALSO set centering margins on the canvas — the
    // two stacked and pushed it off-centre (a gap on the left). NO_CENTER hands
    // centering entirely to CSS, which also re-centres cleanly on resize.
    autoCenter: Phaser.Scale.NO_CENTER,
    autoRound: true,
  },
  // Scene array order = render order; Hud is launched in parallel above Game.
  scene: [BootScene, PreloadScene, TitleScene, LoginScene, MenuScene, CampaignScene, DeckSelectScene, ShopScene, BeachScene, GameScene, HudScene],
};

export const game = new Phaser.Game(config);

// Expose for debugging and automated verification (harmless in this single-page game).
declare global {
  interface Window {
    game: Phaser.Game;
  }
}
window.game = game;
