import React, { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import IconButton from '@material-ui/core/IconButton';
import Tooltip from '@material-ui/core/Tooltip';
import KeyboardIcon from '@material-ui/icons/Keyboard';
import MicIcon from '@material-ui/icons/Mic';
import TimerIcon from '@material-ui/icons/Timer';

import ConjunctionRow from './ConjunctionRow';
import PredictionStrip from './PredictionStrip';
import DemoCounter from './DemoMode';
import {
  ReplyRow,
  TypeRow,
  isSpeechSupported,
  useSpeechRecognition
} from './CaregiverMode';
import { showNotification } from '../Notifications/Notifications.actions';
import { isConfigured, suggestReplies } from './speakeasy.api';
import './SpeakEasyBar.css';

const DEMO_KEY = 'speakeasy.demoMode';

const MIC_BLOCKED =
  'The microphone is blocked. Allow it in the browser, or type instead';
const MIC_ERRORS = {
  'no-speech': 'Nothing heard, please try again or type instead',
  'not-allowed': MIC_BLOCKED,
  'service-not-allowed': MIC_BLOCKED,
  network: 'Speech needs Google Chrome and internet. Please type instead',
  'audio-capture': 'No microphone was found. Please type instead'
};

const readDemoMode = () => {
  try {
    return localStorage.getItem(DEMO_KEY) === 'true';
  } catch (err) {
    return false;
  }
};

/** Everything SpeakEasy adds under the output bar. English only for now. */
export function SpeakEasyBar({
  output,
  lang,
  boardName,
  onTileClick,
  showNotification
}) {
  const [demoMode, setDemoMode] = useState(readDemoMode);
  const [caregiverText, setCaregiverText] = useState('');
  const [replies, setReplies] = useState([]);
  const [typing, setTyping] = useState(false);
  const [hasSuggestions, setHasSuggestions] = useState(false);
  const latestText = useRef('');

  const handleTranscript = async (text) => {
    latestText.current = text;
    setTyping(false);
    setCaregiverText(text);
    setReplies([]);
    try {
      const result = await suggestReplies(text);
      if (latestText.current === text) setReplies(result.replies);
    } catch (err) {
      // The transcript still helps the predictions.
    }
  };

  const { listening, start, stop } = useSpeechRecognition(
    handleTranscript,
    (error) => {
      setTyping(true);
      showNotification(
        MIC_ERRORS[error] ||
          'The microphone is not available. Please type instead'
      );
    }
  );

  const forgetCaregiver = () => {
    latestText.current = '';
    setCaregiverText('');
    setReplies([]);
  };

  // A cleared sentence ends the exchange, so old speech stops steering predictions.
  const hadOutput = useRef(false);
  useEffect(() => {
    if (hadOutput.current && output.length === 0) forgetCaregiver();
    hadOutput.current = output.length > 0;
  }, [output]);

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
          caregiverText={caregiverText}
          onTileClick={onTileClick}
          onVisibleChange={setHasSuggestions}
        />
        <div className="SpeakEasyBar__controls">
          {isSpeechSupported() ? (
            <Tooltip title="Caregiver: tap and speak">
              <IconButton
                aria-label="Caregiver: tap and speak"
                aria-pressed={listening}
                onClick={listening ? stop : start}
                color={listening ? 'secondary' : 'default'}
              >
                <MicIcon />
              </IconButton>
            </Tooltip>
          ) : (
            <Tooltip title="Caregiver: type">
              <IconButton
                aria-label="Caregiver: type"
                aria-pressed={typing}
                onClick={() => setTyping(!typing)}
              >
                <KeyboardIcon />
              </IconButton>
            </Tooltip>
          )}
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
      {hasSuggestions && <ConjunctionRow onTileClick={onTileClick} />}
      {typing && (
        <TypeRow onSubmit={handleTranscript} onClose={() => setTyping(false)} />
      )}
      {caregiverText && (
        <ReplyRow
          transcript={caregiverText}
          replies={replies}
          onReply={(tile) => {
            setReplies([]);
            onTileClick(tile);
          }}
          onClose={forgetCaregiver}
        />
      )}
      {demoMode && <DemoCounter />}
    </>
  );
}

SpeakEasyBar.propTypes = {
  output: PropTypes.arrayOf(PropTypes.object).isRequired,
  lang: PropTypes.string,
  boardName: PropTypes.string,
  onTileClick: PropTypes.func.isRequired,
  showNotification: PropTypes.func.isRequired
};

const mapStateToProps = ({ board, language }) => ({
  output: board.output,
  lang: language.lang
});

export default connect(mapStateToProps, { showNotification })(SpeakEasyBar);
