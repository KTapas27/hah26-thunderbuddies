import React from 'react';
import PropTypes from 'prop-types';
import shortid from 'shortid';
import { Scannable } from 'react-scannable';

import './ConjunctionRow.css';

// Conjunctions are white in the Fitzgerald key, the usual AAC colour code.
const WHITE = 'rgb(255, 255, 255)';

// Only pictures that really show the word. The rest are text only.
export const CONJUNCTIONS = [
  { label: 'and', image: '/symbols/arasaac/ampersand.png' },
  { label: 'or', image: '' },
  { label: 'but', image: '' },
  { label: 'because', image: '' },
  { label: 'so', image: '' },
  { label: 'if', image: '' },
  { label: 'when', image: '' },
  { label: 'before', image: '/symbols/mulberry/before.svg' },
  { label: 'after', image: '/symbols/mulberry/after.svg' },
  { label: 'until', image: '' }
];

/** Joining words that are always one tap away, below the AI suggestions. */
function ConjunctionRow({ onTileClick }) {
  return (
    <Scannable>
      <div className="ConjunctionRow" role="group" aria-label="Joining words">
        {CONJUNCTIONS.map(({ label, image }) => (
          <Scannable key={label}>
            <button
              type="button"
              className="ConjunctionRow__word"
              onClick={() =>
                onTileClick({
                  id: shortid.generate(),
                  label,
                  image,
                  backgroundColor: WHITE
                })
              }
            >
              {image && <img src={image} alt="" />}
              {label}
            </button>
          </Scannable>
        ))}
      </div>
    </Scannable>
  );
}

ConjunctionRow.propTypes = {
  /** Same handler the board tiles use. */
  onTileClick: PropTypes.func.isRequired
};

export default ConjunctionRow;
