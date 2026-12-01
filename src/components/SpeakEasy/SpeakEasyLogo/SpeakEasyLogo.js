import React from 'react';

import { isPackagedApp } from '../../../cordova-util';
import { APP_NAME } from '../brand';
import './SpeakEasyLogo.css';

// Packaged-app asset paths must be relative (served over file://).
const icon = `${isPackagedApp() ? '.' : ''}/images/speakeasy-icon.svg`;

/** Login page logo. Cboard stays credited as the base project. */
function SpeakEasyLogo() {
  return (
    <div className="SpeakEasyLogo">
      <img src={icon} alt="" />
      <h1>{APP_NAME}</h1>
      <p>Say more with fewer taps</p>
      <a
        href="https://github.com/cboard-org/cboard"
        target="_blank"
        rel="noopener noreferrer"
      >
        Based on Cboard
      </a>
    </div>
  );
}

export default SpeakEasyLogo;
