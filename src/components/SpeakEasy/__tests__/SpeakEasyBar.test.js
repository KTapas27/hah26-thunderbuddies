import React from 'react';
import { mount } from 'enzyme';
import { act } from 'react-dom/test-utils';
import { SpeakEasyBar } from '../SpeakEasyBar';
import { suggestReplies } from '../speakeasy.api';

jest.mock('../speakeasy.api', () => ({
  isConfigured: () => true,
  suggestReplies: jest.fn()
}));
jest.mock(
  '../PredictionStrip',
  () =>
    function MockStrip() {
      return null;
    }
);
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

const micButton = 'button[aria-label="Caregiver: tap and speak"]';
const typeAndSend = async (wrapper, text) => {
  wrapper
    .find('.TypeRow input')
    .simulate('change', { target: { value: text } });
  await act(async () => {
    wrapper.find('form.TypeRow').simulate('submit');
  });
  wrapper.update();
};

it.each([
  ['not-allowed', /blocked/],
  ['service-not-allowed', /blocked/],
  ['network', /Chrome/],
  ['audio-capture', /No microphone/],
  ['no-speech', /Nothing heard/],
  ['something-new', /not available/]
])('explains the error %s and offers typing', (error, message) => {
  const showNotification = jest.fn();
  const wrapper = setup({ showNotification });
  wrapper.find(micButton).simulate('click');
  act(() => {
    mic.onerror({ error });
    mic.onend();
  });
  wrapper.update();
  expect(showNotification).toHaveBeenCalledTimes(1);
  expect(showNotification).toHaveBeenCalledWith(expect.stringMatching(message));
  expect(wrapper.find('form.TypeRow').exists()).toBe(true);
});

it('says so when listening ends with no result and no error', () => {
  const showNotification = jest.fn();
  const wrapper = setup({ showNotification });
  wrapper.find(micButton).simulate('click');
  act(() => mic.onend());
  expect(showNotification).toHaveBeenCalledWith(
    expect.stringMatching(/Nothing heard/)
  );
});

it('stays quiet when the caregiver stops the microphone', () => {
  const showNotification = jest.fn();
  const wrapper = setup({ showNotification });
  wrapper.find(micButton).simulate('click');
  wrapper.find(micButton).simulate('click');
  wrapper.update();
  expect(showNotification).not.toHaveBeenCalled();
  expect(wrapper.find('form.TypeRow').exists()).toBe(false);
});

it('gives replies to a typed question', async () => {
  suggestReplies.mockResolvedValue({
    replies: [{ label: 'yes', image: '/y' }]
  });
  const wrapper = setup();
  wrapper.find(micButton).simulate('click');
  act(() => mic.onerror({ error: 'network' }));
  wrapper.update();
  await typeAndSend(wrapper, '  Do you want juice? ');
  expect(suggestReplies).toHaveBeenCalledWith('Do you want juice?');
  expect(wrapper.find('form.TypeRow').exists()).toBe(false);
  expect(wrapper.find('button.Tile').exists()).toBe(true);
});

it('offers typing where speech recognition is unsupported', () => {
  delete window.webkitSpeechRecognition;
  const wrapper = setup();
  expect(wrapper.find(micButton).exists()).toBe(false);
  wrapper.find('button[aria-label="Caregiver: type"]').simulate('click');
  expect(wrapper.find('form.TypeRow').exists()).toBe(true);
});

it('shows the conjunctions only while the AI suggestions are showing', () => {
  const onTileClick = jest.fn();
  const wrapper = setup({ onTileClick });
  expect(wrapper.find('.ConjunctionRow').exists()).toBe(false);
  act(() => wrapper.find('MockStrip').props().onVisibleChange(true));
  wrapper.update();
  wrapper.find('button.ConjunctionRow__word').at(3).simulate('click');
  expect(onTileClick).toHaveBeenCalledWith(
    expect.objectContaining({ label: 'because', image: '' })
  );
  act(() => wrapper.find('MockStrip').props().onVisibleChange(false));
  wrapper.update();
  expect(wrapper.find('.ConjunctionRow').exists()).toBe(false);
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
