import React, { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import shortid from 'shortid';
import Chip from '@material-ui/core/Chip';
import Skeleton from '@material-ui/lab/Skeleton';
import { Scannable } from 'react-scannable';

import Symbol from '../../Board/Symbol';
import Tile from '../../Board/Tile';
import { predict } from '../speakeasy.api';
import { getHistory } from '../sentenceHistory';
import './PredictionStrip.css';

const DEBOUNCE = 150;
const SLOTS = 4;

const describeTime = () =>
  new Date().toLocaleString('en-US', {
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });

function PredictionStrip({
  output,
  boardName,
  caregiverText,
  onTileClick,
  onVisibleChange
}) {
  // status: loading | ready | hidden
  const [state, setState] = useState({ status: 'hidden', predictions: [] });
  const hasLoaded = useRef(false);

  // Live-mode placeholders have no label; they are not words.
  const words = output
    .filter(({ label }) => typeof label === 'string' && label.trim())
    .map(({ label }) => label);
  const sentence = words.join('\n');

  useEffect(() => {
    const controller = new AbortController();
    // Old suggestions no longer fit the sentence, so never leave them tappable.
    if (hasLoaded.current) setState({ status: 'loading', predictions: [] });

    const timer = setTimeout(async () => {
      try {
        const { predictions } = await predict(
          {
            tapped: sentence ? sentence.split('\n') : [],
            context: {
              time: describeTime(),
              board_name: boardName || '',
              caregiver_text: caregiverText || ''
            },
            user_history: getHistory()
          },
          controller.signal
        );
        if (controller.signal.aborted) return;
        hasLoaded.current = true;
        setState({
          status: predictions.length ? 'ready' : 'hidden',
          predictions
        });
      } catch (err) {
        if (controller.signal.aborted) return;
        // Service down or slow: hide quietly and try again on the next tap.
        hasLoaded.current = false;
        setState({ status: 'hidden', predictions: [] });
      }
    }, DEBOUNCE);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [sentence, boardName, caregiverText]);

  const visible = state.status !== 'hidden';
  useEffect(() => {
    if (onVisibleChange) onVisibleChange(visible);
  }, [visible, onVisibleChange]);

  if (!visible) return null;

  const handleClick = ({ label, image }) =>
    onTileClick({
      id: shortid.generate(),
      label,
      image,
      backgroundColor: 'rgb(255, 241, 118)'
    });

  return (
    <Scannable>
      <div
        className="PredictionStrip"
        role="group"
        aria-label="AI suggestions"
        aria-busy={state.status === 'loading'}
      >
        <Chip
          className="PredictionStrip__badge"
          label="AI"
          size="small"
          color="primary"
        />
        {Array.from({ length: SLOTS }, (_, i) => state.predictions[i]).map(
          (prediction, i) => (
            <div className="PredictionStrip__slot" key={i}>
              {state.status === 'loading' && (
                <Skeleton
                  className="PredictionStrip__skeleton"
                  variant="rect"
                  animation="wave"
                />
              )}
              {prediction && (
                <Tile
                  backgroundColor="rgb(255, 241, 118)"
                  onClick={() => handleClick(prediction)}
                >
                  <Symbol image={prediction.image} label={prediction.label} />
                </Tile>
              )}
            </div>
          )
        )}
      </div>
    </Scannable>
  );
}

PredictionStrip.propTypes = {
  output: PropTypes.arrayOf(PropTypes.object).isRequired,
  boardName: PropTypes.string,
  caregiverText: PropTypes.string,
  /** Same handler the board tiles use. */
  onTileClick: PropTypes.func.isRequired,
  /** Called with true while suggestions show and false when they hide. */
  onVisibleChange: PropTypes.func
};

export default PredictionStrip;
