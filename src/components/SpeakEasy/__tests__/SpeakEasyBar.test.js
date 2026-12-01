import React from 'react';
import { mount } from 'enzyme';
import { act } from 'react-dom/test-utils';
import { SpeakEasyBar } from '../SpeakEasyBar';
import { suggestReplies } from '../speakeasy.api';

jest.mock('../speakeasy.api', () => ({
  isConfigured: () => true,
  suggestReplies: jest.fn()
}));
jest.mock('../PredictionStrip', () => () => null);
jest.mock('../DemoMode', () => () => <div id="counter" />);
jest.mock('react-scannable', () => ({
  Scannable: ({ children }) => children
}));

let mic;
class FakeRecognition {
  constructor() {
    mic = this;
  }
  start() {}
  abort() {
    this.onend();
  }
}

const setup = (props) =>
  mount(
    <SpeakEasyBar
      output={[]}
      lang="en-US"
      boardName="Home"
      onTileClick={() => {}}
      showNotification={() => {}}
      {...props}
    />
  );

const say = async (wrapper, text) => {
  wrapper
    .find('button[aria-label="Caregiver: tap and speak"]')
    .simulate('click');
  await act(async () => {
    await mic.onresult({ results: [[{ transcript: text }]] });
    mic.onend();
  });
  wrapper.update();
};

beforeEach(() => {
  localStorage.clear();
  window.webkitSpeechRecognition = FakeRecognition;
  suggestReplies.mockReset();
});
afterEach(() => delete window.webkitSpeechRecognition);

it('shows the transcript and sends a reply through the tile handler', async () => {
  suggestReplies.mockResolvedValue({
    replies: [{ label: 'yes', image: '/y' }]
  });
  const onTileClick = jest.fn();
  const wrapper = setup({ onTileClick });
  await say(wrapper, 'Do you want juice?');
  expect(wrapper.text()).toContain('Do you want juice?');
  wrapper.find('button.Tile').simulate('click');
  expect(onTileClick).toHaveBeenCalledWith(
    expect.objectContaining({ label: 'yes', image: '/y' })
  );
});

it('passes the transcript to the predictions and forgets it on clear', async () => {
  suggestReplies.mockRejectedValue(new Error('down'));
  const wrapper = setup({ output: [{ label: 'I' }] });
  await say(wrapper, 'Hello');
  expect(wrapper.find('[caregiverText="Hello"]').exists()).toBe(true);
  wrapper.setProps({ output: [] });
  wrapper.update();
  expect(wrapper.text()).not.toContain('Hello');
});

it('explains a microphone failure', async () => {
  const showNotification = jest.fn();
  const wrapper = setup({ showNotification });
  wrapper
    .find('button[aria-label="Caregiver: tap and speak"]')
    .simulate('click');
  act(() => mic.onerror({ error: 'not-allowed' }));
  expect(showNotification).toHaveBeenCalledWith(
    'The microphone is not available'
  );
});

it('has no mic button where speech recognition is unsupported', () => {
  delete window.webkitSpeechRecognition;
  expect(setup().find('button[aria-label^="Caregiver"]').exists()).toBe(false);
});

it('remembers demo mode', () => {
  const wrapper = setup();
  expect(wrapper.find('#counter').exists()).toBe(false);
  wrapper.find('button[aria-label^="Demo mode"]').simulate('click');
  expect(wrapper.find('#counter').exists()).toBe(true);
  expect(setup().find('#counter').exists()).toBe(true);
});

it('is hidden for languages the models do not know', () => {
  expect(setup({ lang: 'es-ES' }).isEmptyRender()).toBe(true);
});
