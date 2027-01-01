/**
 * Every course, laid out once while the game is built and kept as it stands in memory (a Node startup snapshot).
 * Laying one out takes a small server fifteen seconds or more, during which nobody gets an answer from it; taken from here it is there at once.
 */
import v8 from 'node:v8';
import { courseOf } from '../shared/course';
import type { Course } from '../shared/layout';
import { spare } from '../shared/shape';

const g = globalThis as { laid?: Course[] };
spare.grids = []; g.laid = ([0, 1, 2, 3, 4, 5, 6] as const).map(courseOf); for (const go of spare.grids) go(); spare.grids = null;
v8.startupSnapshot.setDeserializeMainFunction((dir: string) => {
  if (process.argv.includes('check')) { const ok = g.laid?.length === 7 && g.laid.every((c) => Number.isFinite(c.groundHeight(c.TEES[0].x, -c.TEES[0].d))); process.exit(ok ? 0 : 1); }
  const { createRequire } = process.getBuiltinModule('node:module');
  createRequire(`${process.cwd()}/`)(`${process.cwd()}/${dir}/boot.cjs`);
}, 'dist-server');
