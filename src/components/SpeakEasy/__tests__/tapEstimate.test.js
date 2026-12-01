import boardsJson from '../../../api/boards.json';
import messages from '../../../translations/en-US.json';
import { buildGraph, minTaps, tileTokens, tokenize } from '../tapEstimate';

const intl = { messages, formatMessage: ({ id }) => messages[id] };
const graph = buildGraph(boardsJson.advanced, intl);
const taps = (sentence) => minTaps(tokenize(sentence), 'root', graph);

it('normalises contractions and "to" verbs', () => {
  expect(tokenize("I'm hungry!")).toEqual(['i', 'am', 'hungry']);
  expect(tileTokens('to cook')).toEqual(['cook']);
});

// Same cases and numbers as eval/test_boards.py, so both stay in step.
it.each([
  ['yes', 1], // on the home board
  ['', 0],
  ['water', 2], // open drinks, tap
  ['I want water', 3], // drinks, "I want", "water"
  ['I am hungry', 2], // food, "I'm hungry"
  ['zzz', 3], // on no board
  ['yes water', 3],
  ['I am happy', 3] // emotions, "I am", "happy"
])('%s takes %d taps', (sentence, expected) => {
  expect(taps(sentence)).toBe(expected);
});

it('counts the way back between folders', () => {
  // drinks + water + back + people + dad
  expect(taps('water dad')).toBe(5);
});

it('does not crash on an unknown start board', () => {
  expect(minTaps(['a', 'b'], 'missing', graph)).toBe(2);
});
