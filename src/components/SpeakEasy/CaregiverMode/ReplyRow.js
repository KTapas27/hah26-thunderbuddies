import React from 'react';
import PropTypes from 'prop-types';
import shortid from 'shortid';
import CloseIcon from '@material-ui/icons/Close';
import IconButton from '@material-ui/core/IconButton';
import Typography from '@material-ui/core/Typography';
import { Scannable } from 'react-scannable';

import Symbol from '../../Board/Symbol';
import Tile from '../../Board/Tile';
import './ReplyRow.css';

const GREEN = 'rgb(200, 230, 201)';

/** What the caregiver said, and four quick replies to it. */
function ReplyRow({ transcript, replies, onReply, onClose }) {
  return (
    <Scannable>
      <div className="ReplyRow" role="group" aria-label="Quick replies">
        <Typography className="ReplyRow__heard" variant="body2">
          Heard: “{transcript}”
        </Typography>
        {replies.map((reply) => (
          <div className="PredictionStrip__slot" key={reply.label}>
            <Tile
              backgroundColor={GREEN}
              onClick={() =>
                onReply({
                  id: shortid.generate(),
                  label: reply.label,
                  image: reply.image,
                  backgroundColor: GREEN
                })
              }
            >
              <Symbol image={reply.image} label={reply.label} />
            </Tile>
          </div>
        ))}
        <IconButton aria-label="Close replies" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </div>
    </Scannable>
  );
}

ReplyRow.propTypes = {
  transcript: PropTypes.string.isRequired,
  replies: PropTypes.arrayOf(PropTypes.object).isRequired,
  /** Same handler the board tiles use. */
  onReply: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired
};

export default ReplyRow;
