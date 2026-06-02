import Phaser from 'phaser';
import { FONT, GAME_HEIGHT, GAME_WIDTH } from '../config/game';
import { COLORS } from '../view/palette';
import { fetchProgress, login, signup } from '../net/api';
import { hydrateProgress } from '../ui/campaignProgress';
import { hydrateEconomy } from '../ui/economyStore';
import { hydrateBeach } from '../ui/beachStore';
import { hydrateEndless } from '../ui/endlessStore';

/**
 * Account gate. Renders a themed HTML overlay (real <input>s — far nicer than
 * faking text entry in the canvas) over a dark Phaser backdrop. On a successful
 * sign-in / sign-up it pulls the player's saved progress into the cache and enters
 * the menu. The overlay is torn down on scene shutdown so it never leaks.
 */
export class LoginScene extends Phaser.Scene {
  private overlay: HTMLDivElement | undefined;

  constructor() {
    super('Login');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COLORS.background);
    this.add
      .text(GAME_WIDTH / 2, Math.round(GAME_HEIGHT * 0.16), 'TIDEWALL', {
        fontFamily: 'monospace',
        fontStyle: 'bold',
        fontSize: FONT.title,
        color: COLORS.textPrimary,
      })
      .setOrigin(0.5)
      .setResolution(2);

    this.buildOverlay();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.teardown, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.teardown, this);
  }

  private buildOverlay(): void {
    const el = document.createElement('div');
    el.style.cssText =
      'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;' +
      'background:rgba(7,19,31,0.82);z-index:1000;font-family:monospace;';
    el.innerHTML = `
      <div style="width:340px;max-width:86vw;background:#0c1d2b;border:2px solid #2f6f97;
        border-radius:10px;padding:26px 24px;box-shadow:0 12px 40px rgba(0,0,0,0.5);color:#cdeeff;">
        <div style="font-size:22px;font-weight:bold;margin-bottom:4px;">Sign in</div>
        <div style="font-size:13px;color:#7fa6bd;margin-bottom:18px;">save your progress &amp; unlocks</div>
        <input id="tw-user" placeholder="username" autocomplete="username" spellcheck="false"
          style="width:100%;box-sizing:border-box;margin-bottom:10px;padding:10px;border-radius:6px;
          border:1px solid #2f6f97;background:#06202c;color:#cdeeff;font-family:monospace;font-size:15px;outline:none;" />
        <input id="tw-pass" type="password" placeholder="password" autocomplete="current-password"
          style="width:100%;box-sizing:border-box;margin-bottom:8px;padding:10px;border-radius:6px;
          border:1px solid #2f6f97;background:#06202c;color:#cdeeff;font-family:monospace;font-size:15px;outline:none;" />
        <div id="tw-err" style="min-height:18px;font-size:12px;color:#ffae9b;margin-bottom:10px;"></div>
        <button id="tw-login" style="width:100%;padding:11px;margin-bottom:8px;border:none;border-radius:6px;
          background:#1c5a7a;color:#fff;font-family:monospace;font-size:15px;font-weight:bold;cursor:pointer;">Log in</button>
        <button id="tw-signup" style="width:100%;padding:11px;border:1px solid #2f6f97;border-radius:6px;
          background:transparent;color:#cdeeff;font-family:monospace;font-size:14px;cursor:pointer;">Create account</button>
      </div>`;
    document.body.appendChild(el);
    this.overlay = el;

    const user = el.querySelector<HTMLInputElement>('#tw-user');
    const pass = el.querySelector<HTMLInputElement>('#tw-pass');
    const err = el.querySelector<HTMLDivElement>('#tw-err');
    const loginBtn = el.querySelector<HTMLButtonElement>('#tw-login');
    const signupBtn = el.querySelector<HTMLButtonElement>('#tw-signup');
    if (!user || !pass || !err || !loginBtn || !signupBtn) {
      return;
    }

    const submit = (fn: (u: string, p: string) => Promise<string>): void => {
      void (async (): Promise<void> => {
        err.textContent = '';
        loginBtn.disabled = true;
        signupBtn.disabled = true;
        try {
          await fn(user.value.trim(), pass.value);
          const data = await fetchProgress();
          hydrateProgress(data);
          hydrateEconomy(data);
          hydrateBeach(data);
          hydrateEndless(data);
          this.teardown();
          this.scene.start('Menu');
        } catch (e) {
          err.textContent = e instanceof Error ? e.message : 'Something went wrong';
          loginBtn.disabled = false;
          signupBtn.disabled = false;
        }
      })();
    };

    loginBtn.addEventListener('click', () => {
      submit(login);
    });
    signupBtn.addEventListener('click', () => {
      submit(signup);
    });
    const onEnter = (ev: KeyboardEvent): void => {
      if (ev.key === 'Enter') {
        submit(login);
      }
    };
    user.addEventListener('keydown', onEnter);
    pass.addEventListener('keydown', onEnter);
    user.focus();
  }

  private teardown(): void {
    this.overlay?.remove();
    this.overlay = undefined;
  }
}
