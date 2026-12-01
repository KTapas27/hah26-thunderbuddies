import { getHistory, recordSentence } from '../sentenceHistory';

const symbols = (...labels) => labels.map((label) => ({ label }));

beforeEach(() => localStorage.clear());

it('saves the sentence, once for speak followed by clear', () => {
  recordSentence(symbols('I want', 'water'));
  recordSentence(symbols('I want', 'water'));
  expect(getHistory()).toEqual(['I want water']);
});

it('ignores empty output and unlabelled live tiles', () => {
  recordSentence([]);
  recordSentence([{ label: '' }, { image: 'x' }]);
  expect(getHistory()).toEqual([]);
});

it('keeps only the last 50', () => {
  for (let i = 0; i < 60; i++) recordSentence(symbols(`s${i}`));
  expect(getHistory()).toHaveLength(50);
  expect(getHistory()[49]).toBe('s59');
});

it('survives corrupt storage', () => {
  localStorage.setItem('speakeasy.history', '{oops');
  expect(getHistory()).toEqual([]);
});
