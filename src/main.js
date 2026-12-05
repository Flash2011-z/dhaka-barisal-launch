import { Game } from './game/game.js';
import { t } from './core/i18n.js';
import { save } from './core/save.js';
import { setLang } from './core/i18n.js';

setLang(save.lang);
document.getElementById('loadT').textContent = t('loading');

// let the loading text paint before the heavy world build
requestAnimationFrame(() => setTimeout(() => {
  try {
    window.game = new Game();
  } catch (e) {
    document.getElementById('loadT').textContent = 'Sorry, this device could not start 3D: ' + e.message;
    throw e;
  }
}, 30));
