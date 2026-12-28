/**
 * A gangsaw's blocks, as its machine page shows them (query-api src/blocks.js; the owner, 2026-12-28: "on the machine
 * page, for machine gangsaw ... i need table, showing its production, in queue block, produced block, time of picture
 * clicked and picture used for measurement"). A block is what passed under the gate camera's laser: from then on it is
 * in the queue, until somebody says it is produced. Sizes come in millimetres and are shown in inches (lib/cameras.ts).
 *
 * Pure, so tested: the words of the table.
 */
import type { Translate } from '@/lib/i18n/translate';

/** What is said of a block: waiting, produced, or no block at all (a person, one that went out again) and out of the table. */
export type BlockState = 'queue' | 'produced' | 'removed';

export interface BlockPhoto {
  id: number;
  /** When it was taken, by the camera's own clock. */
  taken_at: string;
  /** Its size in pixels: the corners are in these. */
  width: number | null;
  height: number | null;
  /** The four corners its size was measured by; null when it gave none. */
  corners: [number, number][] | null;
}

export interface Block {
  /** Which it is: the camera's own number for it, on that camera. */
  camera_id: string;
  number: number;
  /** When its end had passed the camera; null: the camera had no clock then. */
  passed_at: string | null;
  /** The photo its size was measured from; with no size (`measured` false) one from the middle, to see what it was. */
  photo: BlockPhoto | null;
  measured: boolean;
  /** No size yet: its photos are still being measured (a few minutes after it passed). */
  measuring: boolean;
  /** Null: not known, never 0. */
  length_mm: number | null;
  width_mm: number | null;
  height_mm: number | null;
  problem: 'no_photos' | 'not_measured' | 'not_whole' | string | null;
  state: BlockState;
  /** Since when it is produced, or out of the table; null in the queue. */
  state_at: string | null;
}

/** A camera whose blocks come to this gangsaw. */
export interface BlockCamera {
  board_id: string;
  online: boolean;
  last_beat_at: string | null;
}

export interface BlocksResponse {
  machine_id: string;
  cameras: BlockCamera[];
  /** The first that came first. */
  queue: Block[];
  /** The latest first, a page at a time. */
  produced: Block[];
  produced_total: number;
  removed: Block[];
  removed_total: number;
}

export const blocksQueryKey = (factoryId: string, machineId: string) => ['machine-blocks', factoryId, machineId] as const;

/** Does this machine have a table of blocks? (An older server does not say what kind a machine is: then it has none.) */
export function hasBlocks(machine: { kind?: string | null } | null | undefined): boolean {
  return machine?.kind === 'gangsaw';
}

/** One block, whichever list it is in. */
export const blockKey = (b: Pick<Block, 'camera_id' | 'number'>) => `${b.camera_id}/${b.number}`;

/** The pages of what was produced as one list: a block that moved from one page to the next meanwhile is there once. */
export function producedOf(pages: readonly BlocksResponse[]): Block[] {
  const seen = new Set<string>();
  return pages.flatMap((p) => p.produced).filter((b) => !seen.has(blockKey(b)) && seen.add(blockKey(b)));
}

/** Where a size would stand and there is none. */
export function noSizeWord(b: Pick<Block, 'measuring'>, t: Translate): string {
  return b.measuring ? t('Measuring…') : t('Not measured');
}

/** What the photo is to the block's size, as a sentence: the one it was measured from, or why there is no size. */
export function photoWord(b: Pick<Block, 'measured' | 'measuring' | 'problem'>, t: Translate): string {
  if (b.measured) return t('The size was measured from this photo.');
  if (b.measuring) return t('Its photos are still being measured. This takes a few minutes.');
  switch (b.problem) {
    case 'not_whole': return t('No size: none of its photos shows the whole block.');
    case 'not_measured': return t("No size: the camera's scale is not set yet. Set it once on the Cameras page, in the camera's Settings.");
    default: return t('No size: no photo of it was measured.');
  }
}

/**
 * What keeps blocks from coming, if anything: no camera sends them here, or the gate camera is off (what passes then
 * comes once it is back: it keeps its pictures). `when`: a time as the page writes it.
 */
export function gateWord(cameras: readonly BlockCamera[], t: Translate, when: (iso: string) => string): string | null {
  if (cameras.length === 0) {
    return t("No camera sends blocks here yet. On the Cameras page, open the gate camera's Settings and choose this machine at Machine it is at.");
  }
  if (cameras.some((c) => c.online)) return null;
  const last = cameras.map((c) => c.last_beat_at).filter((v): v is string => v !== null).sort().at(-1);
  return last
    ? t('The gate camera is offline since {time}. Blocks that pass now show here once it is back.', { time: when(last) })
    : t('The gate camera has not been heard from yet.');
}
