// Acesso a músicas do aparelho: plugin Android, ponte do Windows ou nada (navegador).
//   Android: listDeviceMusic() e pickAudioFiles()
//   Windows: pickAudioFiles() e pickAudioFolder()
import { Capacitor, registerPlugin } from '@capacitor/core';

const desktop = typeof window !== 'undefined' ? window.exodusDesktop : null;

export const localMusic = Capacitor.isNativePlatform()
  ? registerPlugin('ExodusLocalMusic')
  : (desktop ?? null);
