import { brandBoardName, brandMessages } from '../brand';
import { importTranslation } from '../../../i18n';
import { resolveBoardName } from '../../../helpers';

it('names the app in its own messages only', () => {
  const messages = brandMessages({
    'cboard.components.Board.walkthroughWelcome': 'Welcome to Cboard!',
    'cboard.components.Settings.about': 'About Cboard',
    'cboard.components.SymbolSearch.cboardSymbols': 'Cboard Symbols'
  });
  expect(messages).toEqual({
    'cboard.components.Board.walkthroughWelcome': 'Welcome to SpeakEasy AI!',
    'cboard.components.Settings.about': 'About Cboard',
    'cboard.components.SymbolSearch.cboardSymbols': 'Cboard Symbols'
  });
});

it('is applied to every language the app loads', async () => {
  const key = 'cboard.components.Board.walkthroughWelcome';
  expect((await importTranslation('en-US'))[key]).toBe(
    'Welcome to SpeakEasy AI!'
  );
  expect((await importTranslation('es-ES'))[key]).toContain('SpeakEasy AI');
});

it('renames the home board, also one that was saved earlier', () => {
  const intl = { formatMessage: ({ id }) => id };
  expect(brandBoardName('Cboard Classic Home')).toBe('SpeakEasy Home');
  expect(resolveBoardName({ name: 'Cboard Classic Home' }, intl)).toBe(
    'SpeakEasy Home'
  );
  expect(brandBoardName("Sam's Cboard")).toBe("Sam's Cboard");
});
