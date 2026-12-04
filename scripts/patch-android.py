#!/usr/bin/env python3
"""Aplica código e recursos nativos no projeto Android, recriado a cada build."""
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP = ROOT / 'android/app'
MAIN = APP / 'src/main'
MEDIA3 = '1.4.1'  # última linha que compila com compileSdk 34 (Capacitor 6)

PERMISSIONS = [
    'FOREGROUND_SERVICE',
    'FOREGROUND_SERVICE_MEDIA_PLAYBACK',
    'POST_NOTIFICATIONS',
    'WAKE_LOCK',
    'READ_MEDIA_AUDIO',  # Android 13+
    'READ_EXTERNAL_STORAGE',  # até o Android 12
    'ACCESS_COARSE_LOCATION',  # rádios perto de você (só se a pessoa tocar em usar localização)
    'ACCESS_FINE_LOCATION',  # o WebView pede as duas; o Android 12+ deixa escolher "aproximada"
]
# Limite de versão de permissões que o Android novo substituiu.
MAX_SDK = {'READ_EXTERNAL_STORAGE': 32}
SERVICE = '''        <service
            android:name=".PlaybackService"
            android:exported="false"
            android:foregroundServiceType="mediaPlayback">
            <intent-filter>
                <action android:name="androidx.media3.session.MediaSessionService" />
            </intent-filter>
        </service>
'''
SPLASH_ITEMS = '''
        <item name="windowSplashScreenBackground">#0D0D0D</item>
        <item name="windowSplashScreenAnimatedIcon">@drawable/splash_icon</item>'''

shutil.copytree(ROOT / 'native/android', MAIN / 'java', dirs_exist_ok=True)
# Ícones e telas de abertura gerados a partir da LOGO.
shutil.copytree(ROOT / 'native/res', MAIN / 'res', dirs_exist_ok=True)

manifest = MAIN / 'AndroidManifest.xml'
text = manifest.read_text(encoding='utf-8')
if '.PlaybackService' not in text:
    assert '</application>' in text and '</manifest>' in text, 'manifesto inesperado'
    lines = ''.join(
        f'    <uses-permission android:name="android.permission.{name}"'
        + (f' android:maxSdkVersion="{MAX_SDK[name]}"' if name in MAX_SDK else '') + ' />\n'
        for name in PERMISSIONS if f'android.permission.{name}"' not in text
    )
    text = text.replace('</application>', SERVICE + '    </application>')
    # Muitas rádios só transmitem em http; o player nativo precisa aceitar.
    if 'usesCleartextTraffic' not in text:
        text = text.replace('<application', '<application android:usesCleartextTraffic="true"', 1)
    text = text.replace('</manifest>', lines + '</manifest>')
    manifest.write_text(text, encoding='utf-8')

gradle = APP / 'build.gradle'
text = gradle.read_text(encoding='utf-8')
if 'androidx.media3' not in text:
    text += f'''
dependencies {{
    implementation "androidx.media3:media3-exoplayer:{MEDIA3}"
    implementation "androidx.media3:media3-session:{MEDIA3}"
}}
'''
    gradle.write_text(text, encoding='utf-8')

styles = MAIN / 'res/values/styles.xml'
text = styles.read_text(encoding='utf-8')
if 'windowSplashScreenAnimatedIcon' not in text:
    text, found = re.subn(r'(<style name="AppTheme\.NoActionBarLaunch"[^>]*>)',
                          lambda m: m.group(1) + SPLASH_ITEMS, text)
    assert found == 1, 'tema de abertura não encontrado'
    styles.write_text(text, encoding='utf-8')

print('Android: player em segundo plano, ícone e splash configurados.')
