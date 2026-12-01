import React from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';

import PredictionStrip from './PredictionStrip';
import { isConfigured } from './speakeasy.api';
import './SpeakEasyBar.css';

/** Everything SpeakEasy adds under the output bar. English only for now. */
export function SpeakEasyBar({ output, lang, boardName, onTileClick }) {
  if (!isConfigured() || !(lang || 'en').startsWith('en')) return null;

  return (
    <div className="SpeakEasyBar">
      <PredictionStrip
        output={output}
        boardName={boardName}
        onTileClick={onTileClick}
      />
    </div>
  );
}

SpeakEasyBar.propTypes = {
  output: PropTypes.arrayOf(PropTypes.object).isRequired,
  lang: PropTypes.string,
  boardName: PropTypes.string,
  onTileClick: PropTypes.func.isRequired
};

const mapStateToProps = ({ board, language }) => ({
  output: board.output,
  lang: language.lang
});

export default connect(mapStateToProps)(SpeakEasyBar);
