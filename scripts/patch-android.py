#!/usr/bin/env python3
"""Aplica o código nativo no projeto Android, que é recriado a cada build."""
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAIN = ROOT / 'android/app/src/main'

PERMISSIONS = [
    'FOREGROUND_SERVICE',
    'FOREGROUND_SERVICE_MEDIA_PLAYBACK',
    'POST_NOTIFICATIONS',
    'WAKE_LOCK',
]
SERVICE = '''        <service
            android:name=".PlaybackService"
            android:exported="false"
            android:foregroundServiceType="mediaPlayback" />
'''

shutil.copytree(ROOT / 'native/android', MAIN / 'java', dirs_exist_ok=True)

manifest = MAIN / 'AndroidManifest.xml'
text = manifest.read_text(encoding='utf-8')
if '.PlaybackService' not in text:
    assert '</application>' in text and '</manifest>' in text, 'manifesto inesperado'
    lines = ''.join(
        f'    <uses-permission android:name="android.permission.{name}" />\n'
        for name in PERMISSIONS if f'android.permission.{name}"' not in text
    )
    text = text.replace('</application>', SERVICE + '    </application>')
    text = text.replace('</manifest>', lines + '</manifest>')
    manifest.write_text(text, encoding='utf-8')

print('Android: reprodução em segundo plano configurada.')
