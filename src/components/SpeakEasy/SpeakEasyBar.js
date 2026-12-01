import React, { useState } from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import IconButton from '@material-ui/core/IconButton';
import Tooltip from '@material-ui/core/Tooltip';
import TimerIcon from '@material-ui/icons/Timer';

import PredictionStrip from './PredictionStrip';
import DemoCounter from './DemoMode';
import { isConfigured } from './speakeasy.api';
import './SpeakEasyBar.css';

const DEMO_KEY = 'speakeasy.demoMode';

const readDemoMode = () => {
  try {
    return localStorage.getItem(DEMO_KEY) === 'true';
  } catch (err) {
    return false;
  }
};

/** Everything SpeakEasy adds under the output bar. English only for now. */
export function SpeakEasyBar({ output, lang, boardName, onTileClick }) {
  const [demoMode, setDemoMode] = useState(readDemoMode);

  if (!isConfigured() || !(lang || 'en').startsWith('en')) return null;

  const toggleDemoMode = () => {
    const next = !demoMode;
    setDemoMode(next);
    try {
      localStorage.setItem(DEMO_KEY, String(next));
    } catch (err) {
      // Not persisted; still works for this session.
    }
  };

  return (
    <>
      <div className="SpeakEasyBar">
        <PredictionStrip
          output={output}
          boardName={boardName}
          onTileClick={onTileClick}
        />
        <div className="SpeakEasyBar__controls">
          <Tooltip title="Demo mode: count taps saved">
            <IconButton
              aria-label="Demo mode: count taps saved"
              aria-pressed={demoMode}
              onClick={toggleDemoMode}
              color={demoMode ? 'primary' : 'default'}
            >
              <TimerIcon />
            </IconButton>
          </Tooltip>
        </div>
      </div>
      {demoMode && <DemoCounter />}
    </>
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
