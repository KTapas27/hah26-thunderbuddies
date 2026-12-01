import React from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import { injectIntl } from 'react-intl';
import ISO6391 from 'iso-639-1';
import LanguageIcon from '@material-ui/icons/Language';

import { changeLang } from '../../../providers/LanguageProvider/LanguageProvider.actions';
import { getArasaacDB } from '../../../idb/arasaac/arasaacdb';
import messages from '../../Settings/Language/Language.messages';
import './LanguagePicker.css';

// Same names as Settings > Language.
const CUSTOM_NAMES = {
  'sr-ME': () => 'Crnogorski jezik',
  'sr-SP': (code) => `Српски језик${code}`,
  'sr-RS': (code) => `Srpski jezik${code}`,
  'pt-TL': () => 'Tetum',
  'lo-LA': (code) => `ລາວ${code}`
};

export function getLanguageName(lang, langs) {
  const locale = lang.slice(0, 2);
  const isShared = langs.filter((l) => l.slice(0, 2) === locale).length > 1;
  const code = isShared ? ` (${lang})` : '';
  const custom = CUSTOM_NAMES[lang];
  if (custom) return custom(code);
  return `${ISO6391.getNativeName(locale) || lang}${code}`;
}

export function LanguagePicker({ intl, lang, langs, changeLang }) {
  if (!langs.length) return null;
  const options = langs.includes(lang) ? langs : [lang, ...langs];

  const handleChange = ({ target: { value } }) => {
    getArasaacDB()
      .initTextStore(value.slice(0, 2))
      .catch((err) => console.error(err.message));
    changeLang(value);
  };

  return (
    <div className="LanguagePicker">
      <LanguageIcon fontSize="small" aria-hidden="true" />
      <select
        aria-label={intl.formatMessage(messages.language)}
        value={lang}
        onChange={handleChange}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {getLanguageName(option, options)}
          </option>
        ))}
      </select>
    </div>
  );
}

LanguagePicker.propTypes = {
  intl: PropTypes.object.isRequired,
  lang: PropTypes.string.isRequired,
  /** Languages this device can speak, the same list as in Settings */
  langs: PropTypes.arrayOf(PropTypes.string).isRequired,
  changeLang: PropTypes.func.isRequired
};

const mapStateToProps = ({ language }) => ({
  lang: language.lang,
  langs: language.langs
});

export default connect(mapStateToProps, { changeLang })(
  injectIntl(LanguagePicker)
);
