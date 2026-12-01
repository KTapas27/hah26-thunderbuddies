import React, { useState } from 'react';
import PropTypes from 'prop-types';
import Button from '@material-ui/core/Button';
import CloseIcon from '@material-ui/icons/Close';
import IconButton from '@material-ui/core/IconButton';

/** Lets the caregiver type when the microphone cannot be used. */
function TypeRow({ onSubmit, onClose }) {
  const [text, setText] = useState('');
  const question = text.trim();

  const handleSubmit = (event) => {
    event.preventDefault();
    if (question) onSubmit(question);
  };

  return (
    <form className="ReplyRow TypeRow" onSubmit={handleSubmit}>
      <input
        aria-label="Type what the caregiver said"
        placeholder="Type the question, for example: Do you want juice?"
        value={text}
        maxLength={200}
        autoFocus
        onChange={({ target }) => setText(target.value)}
        // Boards move focus on arrow keys, which would steal it from here.
        onKeyDown={(event) => event.stopPropagation()}
      />
      <Button
        type="submit"
        variant="contained"
        color="primary"
        disabled={!question}
      >
        Show replies
      </Button>
      <IconButton aria-label="Close typing" onClick={onClose}>
        <CloseIcon />
      </IconButton>
    </form>
  );
}

TypeRow.propTypes = {
  onSubmit: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired
};

export default TypeRow;
