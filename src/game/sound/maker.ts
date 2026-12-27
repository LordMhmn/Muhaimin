/** Makes sounds on a thread of its own, so working out a crowd of voices never holds up a frame. */
import { make, type SoundName } from './synth';
self.onmessage = (e: MessageEvent<{ name: SoundName; take: number; sr: number }>) => { const { name, take, sr } = e.data, d = make(name, sr, take); (self as unknown as Worker).postMessage({ name, take, d }, [d.buffer]); };
