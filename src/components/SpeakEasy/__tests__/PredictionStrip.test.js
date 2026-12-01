import React from 'react';
import { mount } from 'enzyme';
import { act } from 'react-dom/test-utils';
import PredictionStrip from '../PredictionStrip';
import { predict } from '../speakeasy.api';

jest.mock('../speakeasy.api', () => ({ predict: jest.fn() }));
jest.mock('react-scannable', () => ({
  Scannable: ({ children }) => children
}));

const answer = (...words) => ({
  predictions: words.map((word) => ({ word, label: word, image: `/${word}` }))
});

const settle = async (wrapper, ms = 150) => {
  await act(async () => {
    jest.advanceTimersByTime(ms);
    await Promise.resolve();
    await Promise.resolve();
  });
  wrapper.update();
};

const setup = (props) =>
  mount(<PredictionStrip output={[]} onTileClick={() => {}} {...props} />);

beforeEach(() => {
  jest.useFakeTimers();
  predict.mockReset();
});
afterEach(() => jest.useRealTimers());

it('shows four tiles and sends a tap through the board tile handler', async () => {
  predict.mockResolvedValue(answer('water', 'food', 'help', 'more'));
  const onTileClick = jest.fn();
  const wrapper = setup({ onTileClick, output: [{ label: 'I want' }] });
  await settle(wrapper);
  expect(predict.mock.calls[0][0].tapped).toEqual(['I want']);
  expect(wrapper.find('button')).toHaveLength(4);
  wrapper.find('button').first().simulate('click');
  expect(onTileClick).toHaveBeenCalledWith(
    expect.objectContaining({ label: 'water', image: '/water' })
  );
  expect(onTileClick.mock.calls[0][0].id).toBeTruthy();
});

it('hides quietly when the service is down and recovers on the next tap', async () => {
  predict.mockRejectedValueOnce(new Error('down'));
  const wrapper = setup();
  await settle(wrapper);
  expect(wrapper.isEmptyRender()).toBe(true);

  predict.mockResolvedValue(answer('water'));
  wrapper.setProps({ output: [{ label: 'I want' }] });
  await settle(wrapper);
  expect(wrapper.find('button')).toHaveLength(1);
});

it('debounces fast taps into one request', async () => {
  predict.mockResolvedValue(answer('water'));
  const wrapper = setup();
  await settle(wrapper, 100);
  wrapper.setProps({ output: [{ label: 'a' }] });
  await settle(wrapper, 100);
  wrapper.setProps({ output: [{ label: 'a' }, { label: 'b' }] });
  await settle(wrapper, 150);
  expect(predict).toHaveBeenCalledTimes(1);
  expect(predict.mock.calls[0][0].tapped).toEqual(['a', 'b']);
});

it('never shows a stale answer for an older sentence', async () => {
  let resolveOld;
  predict.mockReturnValueOnce(new Promise((r) => (resolveOld = r)));
  const wrapper = setup();
  await settle(wrapper);
  predict.mockResolvedValue(answer('new'));
  wrapper.setProps({ output: [{ label: 'x' }] });
  await settle(wrapper);
  resolveOld(answer('old'));
  await settle(wrapper, 0);
  expect(wrapper.text()).toContain('new');
  expect(wrapper.text()).not.toContain('old');
});

it('reports when suggestions appear and when the service goes away', async () => {
  const onVisibleChange = jest.fn();
  predict.mockResolvedValueOnce(answer('water'));
  const wrapper = setup({ onVisibleChange });
  await settle(wrapper);
  expect(onVisibleChange).toHaveBeenLastCalledWith(true);
  predict.mockRejectedValueOnce(new Error('down'));
  wrapper.setProps({ output: [{ label: 'I' }] });
  await settle(wrapper);
  expect(onVisibleChange).toHaveBeenLastCalledWith(false);
});
