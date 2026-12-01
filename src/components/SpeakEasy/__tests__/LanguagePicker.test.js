import React from 'react';
import { mount } from 'enzyme';

import {
  LanguagePicker,
  getLanguageName
} from '../LanguagePicker/LanguagePicker';

const mockInitTextStore = jest.fn();
jest.mock('../../../idb/arasaac/arasaacdb', () => ({
  getArasaacDB: () => ({ initTextStore: mockInitTextStore })
}));
jest.mock('react-intl', () => ({
  ...jest.requireActual('react-intl'),
  injectIntl: (C) => C
}));

beforeEach(() => mockInitTextStore.mockResolvedValue());

const intl = { formatMessage: ({ defaultMessage }) => defaultMessage };
const setup = (props) =>
  mount(
    <LanguagePicker
      intl={intl}
      lang="en-US"
      langs={['en-GB', 'en-US', 'fr-FR']}
      changeLang={jest.fn()}
      {...props}
    />
  );

it('lists the available languages by their native name', () => {
  const options = setup().find('option');
  expect(options.map((o) => o.text())).toEqual([
    'English (en-GB)',
    'English (en-US)',
    'Français'
  ]);
  expect(setup().find('select').props().value).toBe('en-US');
});

it('changes the app language and the symbol search language', () => {
  const changeLang = jest.fn();
  setup({ changeLang })
    .find('select')
    .simulate('change', { target: { value: 'fr-FR' } });
  expect(changeLang).toHaveBeenCalledWith('fr-FR');
  expect(mockInitTextStore).toHaveBeenCalledWith('fr');
});

it('keeps the current language in the list when it has no voice', () => {
  const values = setup({ lang: 'hi-IN' })
    .find('option')
    .map((o) => o.props().value);
  expect(values).toContain('hi-IN');
});

it('shows nothing until the languages are loaded', () => {
  expect(setup({ langs: [] }).find('select').exists()).toBe(false);
});

it('names the languages that Cboard labels by hand', () => {
  expect(getLanguageName('pt-TL', ['pt-TL'])).toBe('Tetum');
  expect(getLanguageName('sr-ME', ['sr-ME', 'sr-RS'])).toBe('Crnogorski jezik');
});
