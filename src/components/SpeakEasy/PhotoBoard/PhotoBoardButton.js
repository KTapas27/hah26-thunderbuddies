import React, { useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import { withRouter } from 'react-router-dom';
import Backdrop from '@material-ui/core/Backdrop';
import CircularProgress from '@material-ui/core/CircularProgress';
import Typography from '@material-ui/core/Typography';
import PhotoCameraIcon from '@material-ui/icons/PhotoCamera';

import IconButton from '../../UI/IconButton';
import { createBoard, switchBoard } from '../../Board/Board.actions';
import { addBoardCommunicator } from '../../Communicator/Communicator.actions';
import { showNotification } from '../../Notifications/Notifications.actions';
import { isConfigured, photoToBoard } from '../speakeasy.api';

export function PhotoBoardButton({
  disabled,
  userData,
  createBoard,
  addBoardCommunicator,
  switchBoard,
  showNotification,
  history
}) {
  const input = useRef(null);
  const [loading, setLoading] = useState(false);

  if (!isConfigured()) return null;

  const handleFile = async (event) => {
    const file = event.target.files[0];
    event.target.value = ''; // allow choosing the same photo again
    if (!file) return;
    setLoading(true);
    try {
      const { board, source } = await photoToBoard(file);
      createBoard({
        ...board,
        email: userData.email || board.email,
        author: userData.name || board.author
      });
      addBoardCommunicator(board.id);
      switchBoard(board.id);
      history.replace(`/board/${board.id}`, []);
      showNotification(
        source === 'vision'
          ? `Board "${board.name}" created`
          : 'Photo could not be read, so this board only has starter tiles'
      );
    } catch (err) {
      showNotification('Photo boards are not available right now');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        data-testid="photo-board-input"
        onChange={handleFile}
      />
      <IconButton
        label="Make a board from a photo (AI)"
        disabled={disabled || loading}
        onClick={() => input.current.click()}
      >
        <PhotoCameraIcon />
      </IconButton>
      <Backdrop
        open={loading}
        style={{ zIndex: 1500, color: '#fff', flexDirection: 'column' }}
      >
        <CircularProgress color="inherit" />
        <Typography style={{ marginTop: 16 }} role="status">
          Making a board from your photo…
        </Typography>
      </Backdrop>
    </>
  );
}

PhotoBoardButton.propTypes = {
  disabled: PropTypes.bool,
  userData: PropTypes.object,
  createBoard: PropTypes.func.isRequired,
  addBoardCommunicator: PropTypes.func.isRequired,
  switchBoard: PropTypes.func.isRequired,
  showNotification: PropTypes.func.isRequired,
  history: PropTypes.object.isRequired
};

PhotoBoardButton.defaultProps = { userData: {} };

const mapStateToProps = ({ app }) => ({ userData: app.userData });

const mapDispatchToProps = {
  createBoard,
  addBoardCommunicator,
  switchBoard,
  showNotification
};

export default connect(
  mapStateToProps,
  mapDispatchToProps
)(withRouter(PhotoBoardButton));
