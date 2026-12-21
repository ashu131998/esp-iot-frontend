/**
 * A pinch stopped on iPhones and iPads (components/no-zoom.tsx stopPinchZoom): WebKit's gesture events are cancelled
 * there; a browser without them gets nothing added; the undo takes the listeners away.
 */
import { describe, expect, it } from 'vitest';

import { stopPinchZoom } from '@/components/no-zoom';

const gesture = (target: EventTarget, type: string) => {
  const event = new Event(type, { cancelable: true });
  target.dispatchEvent(event);
  return event.defaultPrevented;
};

describe('a pinch on an iPhone', () => {
  it('WebKit (it has gesture events): the pinch\'s start, change and end are cancelled', () => {
    const doc = new EventTarget() as unknown as Document;
    const undo = stopPinchZoom({ ongesturestart: null }, doc);
    for (const type of ['gesturestart', 'gesturechange', 'gestureend']) expect(gesture(doc, type), type).toBe(true);
    undo();
    for (const type of ['gesturestart', 'gesturechange', 'gestureend']) expect(gesture(doc, type), `${type} after the undo`).toBe(false);
  });

  it('a browser without gesture events (Android, a computer): nothing is added', () => {
    const doc = new EventTarget() as unknown as Document;
    stopPinchZoom({}, doc);
    expect(gesture(doc, 'gesturestart')).toBe(false);
  });

  it('never a touchmove listener: scrolling never waits for the page\'s script', () => {
    const added: string[] = [];
    const doc = { addEventListener: (type: string) => { added.push(type); }, removeEventListener: () => {} } as unknown as Document;
    stopPinchZoom({ ongesturestart: null }, doc);
    expect(added).toEqual(['gesturestart', 'gesturechange', 'gestureend']);
  });
});
