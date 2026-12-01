// Fewest taps a skilled user needs for a sentence on the boards alone, folder
// navigation included. eval/boards.py implements the same rules.
import { resolveTileLabel } from '../../helpers';

// A word on no board must be typed or added by hand. Three taps is a low
// estimate, so the saving shown is conservative.
export const MISSING_WORD_TAPS = 3;

const EXPAND = {
  "i'm": ['i', 'am'],
  "don't": ['do', 'not'],
  "can't": ['can', 'not'],
  "let's": ['let', 'us'],
  "it's": ['it', 'is']
};

export function tokenize(text) {
  const words =
    (text || '')
      .toLowerCase()
      .replace(/’/g, "'")
      .match(/[a-z0-9]+(?:'[a-z]+)?/g) || [];
  return words.reduce((all, word) => all.concat(EXPAND[word] || [word]), []);
}

// "to cook" tiles say "cook".
export function tileTokens(label) {
  const tokens = tokenize(label);
  return tokens.length > 1 && tokens[0] === 'to' ? tokens.slice(1) : tokens;
}

/** Map of boardId -> { phrases: [[token]], links: [boardId] } (links include back) */
export function buildGraph(boards, intl) {
  const graph = {};
  boards.forEach((board) => {
    graph[board.id] = { phrases: [], links: [] };
  });
  boards.forEach((board) => {
    (board.tiles || []).forEach((tile) => {
      if (!tile) return;
      if (tile.loadBoard) {
        if (!graph[tile.loadBoard]) return;
        graph[board.id].links.push(tile.loadBoard);
        graph[tile.loadBoard].links.push(board.id);
        return;
      }
      const tokens = tileTokens(resolveTileLabel(tile, intl));
      if (tokens.length) graph[board.id].phrases.push(tokens);
    });
  });
  return graph;
}

/** Shortest path over (position in sentence, current board). */
export function minTaps(tokens, startBoardId, graph) {
  if (!graph[startBoardId]) return tokens.length;
  const best = new Map();
  const buckets = [[[0, startBoardId]]];
  for (let cost = 0; cost < buckets.length; cost++) {
    const bucket = buckets[cost] || [];
    for (let i = 0; i < bucket.length; i++) {
      const [pos, boardId] = bucket[i];
      if (pos === tokens.length) return cost;
      const key = `${pos}|${boardId}`;
      if (best.has(key)) continue;
      best.set(key, cost);
      const push = (extra, nextPos, nextBoard) => {
        buckets[cost + extra] = buckets[cost + extra] || [];
        buckets[cost + extra].push([nextPos, nextBoard]);
      };
      const { phrases, links } = graph[boardId];
      phrases.forEach((phrase) => {
        if (phrase.every((token, j) => tokens[pos + j] === token))
          push(1, pos + phrase.length, boardId);
      });
      links.forEach((next) => push(1, pos, next));
      push(MISSING_WORD_TAPS, pos + 1, boardId);
    }
  }
  return 0;
}
