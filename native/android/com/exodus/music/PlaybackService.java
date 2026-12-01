package com.exodus.music;

import android.app.PendingIntent;
import android.content.Intent;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;
import com.google.common.util.concurrent.Futures;
import com.google.common.util.concurrent.ListenableFuture;
import java.util.ArrayList;
import java.util.List;

/**
 * Player de áudio nativo. Vive num serviço em primeiro plano, fora do WebView:
 * a fila continua tocando com o app minimizado ou a tela bloqueada, e o Media3
 * cria a notificação de mídia com os controles.
 */
public class PlaybackService extends MediaSessionService {

    private MediaSession session;

    @Override
    public void onCreate() {
        super.onCreate();
        ExoPlayer player = new ExoPlayer.Builder(this)
                .setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(C.USAGE_MEDIA)
                        .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
                        .build(), true) // pausa em ligações e outros apps de áudio
                .setHandleAudioBecomingNoisy(true) // fone desconectado
                .setWakeMode(C.WAKE_MODE_NETWORK)
                .build();

        PendingIntent openApp = PendingIntent.getActivity(this, 0,
                new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_IMMUTABLE);

        session = new MediaSession.Builder(this, player)
                .setSessionActivity(openApp)
                .setCallback(new MediaSession.Callback() {
                    // O endereço do áudio não atravessa o controlador: é recomposto aqui.
                    @Override
                    public ListenableFuture<List<MediaItem>> onAddMediaItems(
                            MediaSession mediaSession,
                            MediaSession.ControllerInfo controller,
                            List<MediaItem> items) {
                        List<MediaItem> resolved = new ArrayList<>();
                        for (MediaItem item : items) {
                            resolved.add(item.buildUpon().setUri(item.requestMetadata.mediaUri).build());
                        }
                        return Futures.immediateFuture(resolved);
                    }
                })
                .build();
    }

    @Override
    public MediaSession onGetSession(MediaSession.ControllerInfo controller) {
        return session;
    }

    /** Fechado nos recentes: continua só se ainda estiver tocando. */
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        if (session == null) return;
        Player player = session.getPlayer();
        if (!player.getPlayWhenReady() || player.getMediaItemCount() == 0
                || player.getPlaybackState() == Player.STATE_ENDED) {
            stopSelf();
        }
    }

    @Override
    public void onDestroy() {
        if (session != null) {
            session.getPlayer().release();
            session.release();
            session = null;
        }
        super.onDestroy();
    }
}
