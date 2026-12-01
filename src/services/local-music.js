// Músicas do aparelho via plugin nativo (native/android). No navegador não existe.
import { Capacitor, registerPlugin } from '@capacitor/core';

export const localMusic = Capacitor.isNativePlatform() ? registerPlugin('ExodusLocalMusic') : null;
