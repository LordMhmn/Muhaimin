/** Account emails. They go out through a small script in the game's own Gmail (docs/gmail-script.js), over HTTPS because free hosts block mail ports. */
export type Letter = { to: string; username: string } & ({ kind: 'confirm' | 'reset'; code: string } | { kind: 'changed' });
/** Gmail allows about 100 a day; stop a little before, so one bad day cannot lock the mailbox. */
const DAY = 90;

export class Post {
  private day = 0; private sent = 0;
  constructor(private url: string | undefined) {}
  get works() { return !!this.url; }
  /** False when it could not be sent. Never throws, and never logs who it was for. */
  async send(l: Letter): Promise<boolean> {
    if (!this.url) return false; const today = Math.floor(Date.now() / 86_400_000); if (today !== this.day) { this.day = today; this.sent = 0; }
    if (this.sent >= DAY) { console.error('Email: the daily limit is reached'); return false; } this.sent++;
    try {
      const res = await fetch(this.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(l), signal: AbortSignal.timeout(20_000) });
      const r = await res.json().catch(() => null) as { ok?: boolean } | null; if (res.ok && r?.ok) return true; console.error(`Email: the mail script refused (${res.status})`);
    } catch (e) { console.error('Email: could not reach the mail script:', (e as Error).name); } return false;
  }
}
