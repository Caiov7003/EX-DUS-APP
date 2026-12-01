// Plugin nativo (native/android). No navegador não existe.
import { Capacitor, registerPlugin } from '@capacitor/core';

export const nativePlayback = Capacitor.isNativePlatform() ? registerPlugin('ExodusPlayback') : null;

let screenOn = false;

export function keepScreenOn(enabled) {
  if (screenOn === enabled) return;
  screenOn = enabled;
  nativePlayback?.keepScreenOn({ enabled }).catch(error => console.warn(error));
}
