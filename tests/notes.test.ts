import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Me } from '../shared/account';

const sent: unknown[] = [];
vi.mock('../src/net/account', () => ({ ask: async (p: string, b: unknown) => { sent.push([p, b]); return {}; }, keep: (c: unknown) => { sent.push(c); } }));
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
const { answer, notesFrom, putAway, remind, tell } = await import('../src/net/notes'), { getState, setState } = await import('../src/store');
const me = (o: Partial<Me> = {}): Me => ({ username: 'jon', name: 'Jon', friends: [], asking: [], asked: [], invites: [], news: [], gifts: [], party: null, live: [], ...o }) as unknown as Me, mia = { username: 'mia', name: 'Mia' }, ids = () => getState().notes.map((n) => n.id);
beforeEach(() => { tell(null, null); sent.length = 0; setState({ screen: 'menu', account: null }); });

describe('notifications', () => {
  it('shows who added you as soon as you sign in, once, and again after a round', () => {
    const now = me({ asking: [mia] }); setState({ account: now }); tell(null, now); expect(ids()).toEqual(['ask:mia']); expect(getState().notes[0]).toMatchObject({ name: 'Mia', text: 'added you as a friend' });
    putAway('ask:mia'); tell(now, now); expect(ids()).toEqual([]); remind(); expect(ids()).toEqual(['ask:mia']);
    putAway('ask:mia', true); remind(); expect(ids()).toEqual([]); // closed by hand
  });
  it('says yes or no for you, and goes when it was answered elsewhere', async () => {
    const now = me({ asking: [mia], invites: [{ id: 'p1', from: 'Ola' }] }); tell(me(), now); expect(ids()).toEqual(['party:p1', 'ask:mia']);
    await answer(getState().notes[0], true); expect(sent).toEqual([['party', { do: 'join', id: 'p1' }]]); expect(getState().notes.find((n) => n.id === 'party:p1')?.done).toBe(true); tell(now, me()); expect(ids()).toEqual(['party:p1']);
  });
  it('tells of a yes once, of people joining the party, and of gifts only on the course', () => {
    const news = [{ at: 77, ...mia }], party = (m: string[]) => ({ id: 'q', leader: 'jon', invited: [], members: m.map((u) => ({ username: u, name: u })) }) as unknown as Me['party'], gifts = [{ at: 5, coins: 1500, items: ['x'], note: '' }];
    tell(null, me({ news })); expect(ids()).toEqual(['friend:77']); expect(sent).toEqual([{ heard: [77] }]); tell(me(), me()); expect(ids()).toEqual(['friend:77']);
    expect(notesFrom(me({ party: party(['jon']) }), me({ party: party(['jon', 'ola']) }), false).map((n) => n.text)).toEqual(['joined your party']); expect(notesFrom(me(), me({ gifts }), false)).toEqual([]); expect(notesFrom(me(), me({ gifts }), true)[0].text).toBe('1,500 coins and 1 item. Waiting for you in the menu');
  });
  it('is somebody else\'s after signing in as them', () => { tell(null, me({ asking: [mia] })); tell(null, null); expect(ids()).toEqual([]); tell(null, me({ username: 'ola' })); expect(ids()).toEqual([]); });
});
