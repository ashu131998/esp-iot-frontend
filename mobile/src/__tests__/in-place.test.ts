import { IN_PLACE_MS, inPlaceNow, openInPlace } from '../lib/in-place';

describe('a page opened in place (no slide): the plant cards to a plant’s app', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it('is off until asked for, on for a second from the push, then off again (the way back slides)', () => {
    expect(inPlaceNow()).toBe(false);
    openInPlace();
    expect(inPlaceNow()).toBe(true);
    jest.advanceTimersByTime(IN_PLACE_MS - 1);
    expect(inPlaceNow()).toBe(true);
    jest.advanceTimersByTime(1);
    expect(inPlaceNow()).toBe(false);
  });

  it('asked for again within the second: a full second from the last ask', () => {
    openInPlace();
    jest.advanceTimersByTime(IN_PLACE_MS - 100);
    openInPlace();
    jest.advanceTimersByTime(IN_PLACE_MS - 1);
    expect(inPlaceNow()).toBe(true);
    jest.advanceTimersByTime(1);
    expect(inPlaceNow()).toBe(false);
  });
});
