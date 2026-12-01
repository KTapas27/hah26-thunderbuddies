// The app's own name. Credits, the About page and the Cboard symbol set keep
// Cboard's name on purpose: they really are Cboard's.
export const APP_NAME = 'SpeakEasy AI';
const HOME_NAME = 'SpeakEasy Home';

const P = 'cboard.components.';
const APP_NAME_KEYS = [
  'WelcomeScreenInformation.heading',
  'WelcomeScreenInformation.text',
  'AuthScreenInformation.heading',
  'Board.emptyVoiceAlert',
  'Board.walkthroughWelcome',
  'Board.walkthroughStart',
  'Login.loginToCboard',
  'ChangePassword.changePasswordText',
  'ResetToursItem.resetToursSecondary',
  'BoardShare.subject',
  'BoardShare.body',
  'PhraseShare.subject',
  'Settings.walkthroughSettingsDesc',
  'Settings.walkthroughExport',
  'Settings.Language.ttsEngineError'
].map((key) => P + key);

/** Saved boards keep the name they were created with, so fix it on display. */
export const brandBoardName = (name) =>
  name.replace(/^Cboard Classic Home$/, HOME_NAME);

/** Puts our name in the app's own messages, in every language. */
export function brandMessages(messages) {
  const branded = { ...messages };
  APP_NAME_KEYS.forEach((key) => {
    if (branded[key]) {
      branded[key] = branded[key].replace(/\bCboard\b/g, APP_NAME);
    }
  });
  return branded;
}
