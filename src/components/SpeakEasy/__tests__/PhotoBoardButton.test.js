import React from 'react';
import { shallow } from 'enzyme';
import { PhotoBoardButton } from '../PhotoBoard/PhotoBoardButton';
import { photoToBoard } from '../speakeasy.api';

jest.mock('../speakeasy.api', () => ({
  isConfigured: () => true,
  photoToBoard: jest.fn()
}));

const props = () => ({
  userData: {},
  createBoard: jest.fn(),
  addBoardCommunicator: jest.fn(),
  switchBoard: jest.fn(),
  showNotification: jest.fn(),
  history: { replace: jest.fn() }
});
const board = { id: 'abc', name: 'Menu', email: '', author: 'x', tiles: [] };
const pick = (p) =>
  shallow(<PhotoBoardButton {...p} />)
    .find('input')
    .prop('onChange')({ target: { files: [{}], value: 'x' } });

it('creates the board, opens it and says so', async () => {
  photoToBoard.mockResolvedValue({ board, source: 'vision' });
  const p = props();
  await pick(p);
  expect(p.createBoard).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'abc', tiles: [] })
  );
  expect(p.addBoardCommunicator).toHaveBeenCalledWith('abc');
  expect(p.switchBoard).toHaveBeenCalledWith('abc');
  expect(p.history.replace).toHaveBeenCalledWith('/board/abc', []);
});

it('is honest when only starter tiles came back', async () => {
  photoToBoard.mockResolvedValue({ board, source: 'fallback' });
  const p = props();
  await pick(p);
  expect(p.showNotification.mock.calls[0][0]).toMatch(/starter tiles/);
});

it('creates nothing when the service is down', async () => {
  photoToBoard.mockRejectedValue(new Error('down'));
  const p = props();
  await pick(p);
  expect(p.createBoard).not.toHaveBeenCalled();
  expect(p.showNotification).toHaveBeenCalledTimes(1);
});
