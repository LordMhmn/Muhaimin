/** Plays what the speaker in the nearest cart is playing, as loud as it would be from where the player stands. */
import { SPEAKER_REACH, speakerLoudness, type Music } from '../../shared/game';
import { getState, setState, toast } from '../store';
import type { GameAudio } from './sound/Audio';

interface Tube { loadVideoById(o: { videoId: string; startSeconds: number }): void; loadPlaylist(o: { list: string; listType: string }): void; setVolume(v: number): void; mute(): void; unMute(): void; playVideo(): void; pauseVideo(): void; seekTo(s: number, ahead: boolean): void; getCurrentTime(): number; getDuration(): number; destroy(): void }
interface TubeApi { Player: new (el: HTMLElement, o: object) => Tube }
declare global { interface Window { YT?: TubeApi; onYouTubeIframeAPIReady?: () => void } }
let api: Promise<TubeApi> | null = null;
/** YouTube's own player, which is the only way it allows its videos to be played on another site. */
const youtube = () => (api ??= new Promise<TubeApi>((ok, no) => {
  if (window.YT?.Player) { ok(window.YT); return; } window.onYouTubeIframeAPIReady = () => ok(window.YT!);
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { api = null; s.remove(); no(new Error('YouTube could not be reached')); }; document.head.append(s);
}));
const WHY: Record<number, string> = { 2: 'That YouTube link does not work', 5: 'This browser cannot play that video', 100: 'That video is private or was removed', 101: 'Its owner does not let that video play outside YouTube. Try another', 150: 'Its owner does not let that video play outside YouTube. Try another', 153: 'YouTube would not play that video here' };

export interface Boom { id: string; name: string; music: Music | null; x: number; z: number; own: boolean }
export class Speaker {
  /** Where the video goes, while its window is on the page. */ private box: HTMLElement | null = null; private tube: Tube | null = null; private ready = false; private making = 0; private on = ''; private failed = ''; private paused = false; /** Whether the picture is moving, rather than waiting for a tap or for the next one. */ private rolling = false;
  /** The window with the video in it, while the video runs. */ get window(): HTMLElement | null { return this.rolling && !this.paused && this.on ? this.box?.parentElement ?? null : null; }
  /** Something the player has chosen not to hear. */ private hushed = '';
  constructor(private audio: GameAudio, private now: () => number) {}
  static key = (id: string, m: Music) => `${id}|${m.src}|${m.id}|${m.since}`;

  update(ear: { x: number; z: number }, carts: Boom[]): void {
    let best: Boom | null = null, near = SPEAKER_REACH; for (const c of carts) { if (!c.music) continue; const d = Math.hypot(c.x - ear.x, c.z - ear.z); if (d < near) { near = d; best = c; } }
    const s = getState(), key = best?.music ? Speaker.key(best.id, best.music) : ''; if (key !== (s.heard?.key ?? '')) setState({ heard: best?.music ? { key, name: best.name, own: best.own, music: best.music } : null });
    const loud = best && s.settings.sound && key !== this.hushed ? speakerLoudness(near) * s.settings.music : 0, m = best?.music;
    this.audio.radio(m?.src === 'radio' ? m.id : null, m ? this.now() - m.since : 0, best, loud);
    this.video(m && m.src !== 'radio' && key !== this.failed && key !== this.hushed ? m : null, key, loud);
  }
  private video(m: Music | null, key: string, loud: number): void {
    // Folded away means paused as well: YouTube lets nothing play that cannot be seen. Unfolded, it goes on where the cart has got to.
    if (!m || !this.box || getState().tubeFolded) { if (this.tube && this.ready && !this.paused) { this.tube.pauseVideo(); this.paused = true; } this.on = ''; return; }
    if (!this.tube) { if (!this.making) this.open(this.box); return; } if (!this.ready) return;
    this.tube.setVolume(Math.round(loud * 100)); if (this.on === key) return; this.on = key; this.paused = false; this.tube.unMute();
    if (m.src === 'list') this.tube.loadPlaylist({ list: m.id, listType: 'playlist' }); else this.tube.loadVideoById({ videoId: m.id, startSeconds: Math.max(0, Math.floor(this.now() - m.since)) });
  }
  private open(box: HTMLElement): void {
    const turn = ++this.making, el = document.createElement('div'); box.replaceChildren(el);
    youtube().then((yt) => {
      if (turn !== this.making || this.box !== box) return;
      this.tube = new yt.Player(el, { width: '100%', height: '100%', playerVars: { autoplay: 1, controls: 1, disablekb: 1, playsinline: 1, rel: 0, origin: location.origin }, events: {
        onReady: () => { this.ready = true; },
        onStateChange: (e: { data: number }) => { if (e.data === 1) this.rolling = true; else if (e.data === 0 || e.data === 2 || e.data === 5) this.rolling = false; },
        onError: (e: { data: number }) => { const h = getState().heard; this.failed = h?.key ?? ''; setState({ tubeError: WHY[e.data] ?? 'That video would not play' }); toast(WHY[e.data] ?? 'That video would not play'); },
      } });
    }, (e: Error) => { this.making = 0; this.failed = getState().heard?.key ?? ''; setState({ tubeError: e.message }); toast(e.message); });
  }
  /** The window for the video has come or gone. */
  attach(box: HTMLElement | null): void { if (box === this.box) return; this.close(); this.box = box; }
  private close(): void { this.making = 0; this.tube?.destroy(); this.tube = null; this.ready = this.paused = this.rolling = false; this.on = ''; this.box = null; }
  /** Stop hearing this one, without turning it off for everybody else. */
  hush(): void { this.hushed = getState().heard?.key ?? ''; setState({ hushed: this.hushed }); }
  retry(): void { this.failed = this.hushed = ''; setState({ tubeError: null, hushed: '' }); }
  stop(): void { this.audio.radio(null, 0, null, 0); setState({ heard: null, tubeError: null, hushed: '' }); this.failed = this.hushed = ''; this.on = ''; }
}
