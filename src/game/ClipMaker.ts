import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { stamp } from './BallCam';

export const CLIP = { w: 1920, h: 1080 };
const CODECS = [['avc1.640032', 'avc'], ['avc1.64002a', 'avc'], ['avc1.4d002a', 'avc'], ['avc1.42e02a', 'avc'], ['vp09.00.41.08', 'vp9']] as const;

/** Turns pictures into an MP4. They can arrive faster or slower than real time: each one says when it belongs. */
export class ClipMaker {
  private paper = document.createElement('canvas'); private g: CanvasRenderingContext2D;
  private n = 0; /** When the first picture was taken: a video has to begin at nought. */ private began: number | null = null; private failed: Error | null = null;
  private constructor(private encoder: VideoEncoder, private muxer: Muxer<ArrayBufferTarget>, readonly fps: number, private caption: string, /** Without the name of the game across it. */ private plain = false) {
    this.paper.width = CLIP.w; this.paper.height = CLIP.h; this.g = this.paper.getContext('2d', { alpha: false })!;
  }
  /** Null when this browser cannot make video. */
  static async open(fps: number, caption: string, plain = false): Promise<ClipMaker | null> {
    if (typeof VideoEncoder === 'undefined') return null;
    for (const [codec, kind] of CODECS) {
      const config: VideoEncoderConfig = { codec, width: CLIP.w, height: CLIP.h, framerate: fps, bitrate: fps > 40 ? 18_000_000 : 11_000_000, latencyMode: 'quality', ...(kind === 'avc' ? { avc: { format: 'avc' as const } } : {}) };
      try { if (!(await VideoEncoder.isConfigSupported(config)).supported) continue; } catch { continue; }
      const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: kind, width: CLIP.w, height: CLIP.h, frameRate: fps }, fastStart: 'in-memory' });
      let made: ClipMaker | null = null; const encoder = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => { if (made) made.failed = e; } }); encoder.configure(config);
      return (made = new ClipMaker(encoder, muxer, fps, caption, plain));
    }
    return null;
  }
  /** Still working through what it has been given. */
  get busy() { return this.encoder.encodeQueueSize > 3; }
  get broken() { return this.failed !== null || this.encoder.state === 'closed'; }
  /** `at`, in seconds, for pictures taken as things happen, and `part` for only a piece of the canvas. */
  add(from: HTMLCanvasElement, at?: number, part?: readonly [x: number, y: number, w: number, h: number]): void {
    if (part) this.g.drawImage(from, ...part, 0, 0, CLIP.w, CLIP.h); else this.g.drawImage(from, 0, 0, CLIP.w, CLIP.h); if (!this.plain) stamp(this.g, CLIP.w, CLIP.h, this.caption);
    if (at !== undefined) at -= this.began ??= at;
    const f = new VideoFrame(this.paper, { timestamp: Math.round(at === undefined ? (this.n * 1e6) / this.fps : at * 1e6), duration: Math.round(1e6 / this.fps) }); this.encoder.encode(f, { keyFrame: this.n % (this.fps * 2) === 0 }); f.close(); this.n++;
  }
  async finish(): Promise<File> {
    await this.encoder.flush(); this.encoder.close(); this.muxer.finalize();
    return new File([this.muxer.target.buffer], `concede-${(this.caption || 'shot').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.mp4`, { type: 'video/mp4' });
  }
  drop(): void { if (this.encoder.state !== 'closed') this.encoder.close(); }
}
/** Phones get their own share sheet, which can put it in the photo library; computers download it. */
export async function deliver(file: File, said = 'Clip saved to your downloads'): Promise<string | null> {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return null; } catch (e) { if ((e as Error).name === 'AbortError') return null; }
  }
  const url = URL.createObjectURL(file), a = document.createElement('a'); a.href = url; a.download = file.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); return said;
}
