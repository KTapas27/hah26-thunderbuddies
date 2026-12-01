// Counts every tap the user makes for the current sentence. Plain module state
// so existing Cboard handlers need only a one-line call.
let state = { taps: 0, startBoardId: null };
const listeners = new Set();

const set = (next) => {
  state = next;
  listeners.forEach((listener) => listener(state));
};

/** @param {string} [boardId] board shown when the tap happened */
export const recordTap = (boardId) =>
  set({
    taps: state.taps + 1,
    startBoardId: state.startBoardId || boardId || null
  });

export const resetTaps = () => set({ taps: 0, startBoardId: null });

export const getTaps = () => state;

export const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
