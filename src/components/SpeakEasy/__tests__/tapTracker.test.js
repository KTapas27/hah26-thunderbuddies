import { getTaps, recordTap, resetTaps, subscribe } from '../tapTracker';

beforeEach(resetTaps);

it('counts taps and remembers where the sentence started', () => {
  recordTap('root');
  recordTap('food');
  recordTap();
  expect(getTaps()).toEqual({ taps: 3, startBoardId: 'root' });
});

it('notifies subscribers until they leave, and resets', () => {
  const seen = [];
  const leave = subscribe(({ taps }) => seen.push(taps));
  recordTap('root');
  resetTaps();
  leave();
  recordTap('root');
  expect(seen).toEqual([1, 0]);
});
