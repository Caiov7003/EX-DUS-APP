package com.exodus.music;

import android.Manifest;
import android.content.ComponentName;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.Player;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.common.util.concurrent.ListenableFuture;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
import org.json.JSONException;
import org.json.JSONObject;

/** Ponte entre o player em JavaScript e o PlaybackService. */
@CapacitorPlugin(name = "ExodusPlayback")
public class PlaybackPlugin extends Plugin {

    // Identifica cada carga de fila; fica nos extras do item para sobreviver ao app.
    private static final String GENERATION = "generation";

    private ListenableFuture<MediaController> future;
    private boolean askedNotifications = false;

    private final Player.Listener listener = new Player.Listener() {
        @Override
        public void onEvents(Player player, Player.Events events) {
            notifyListeners("state", snapshot(player));
        }
    };

    /** Entrega o controlador na thread principal, criando a conexão se preciso. */
    private void withController(PluginCall call, Consumer<MediaController> action) {
        getActivity().runOnUiThread(() -> {
            if (future == null) {
                SessionToken token = new SessionToken(getContext(),
                        new ComponentName(getContext(), PlaybackService.class));
                future = new MediaController.Builder(getContext(), token).buildAsync();
                future.addListener(() -> {
                    try {
                        future.get().addListener(listener);
                    } catch (Exception error) {
                        future = null;
                    }
                }, ContextCompat.getMainExecutor(getContext()));
            }
            ListenableFuture<MediaController> pending = future;
            pending.addListener(() -> {
                try {
                    action.accept(pending.get());
                } catch (Exception error) {
                    future = null;
                    call.reject("Player nativo indisponível", error);
                }
            }, ContextCompat.getMainExecutor(getContext()));
        });
    }

    private static JSObject snapshot(Player player) {
        MediaItem item = player.getCurrentMediaItem();
        Bundle extras = item == null ? null : item.mediaMetadata.extras;
        long duration = player.getDuration();
        int state = player.getPlaybackState();
        JSObject result = new JSObject();
        result.put("id", item == null ? "" : item.mediaId);
        result.put("generation", extras == null ? 0 : extras.getLong(GENERATION));
        result.put("playing", player.getPlayWhenReady()
                && (state == Player.STATE_READY || state == Player.STATE_BUFFERING));
        result.put("ended", state == Player.STATE_ENDED);
        result.put("error", player.getPlayerError() != null);
        result.put("position", player.getCurrentPosition() / 1000.0);
        result.put("duration", duration == C.TIME_UNSET ? 0 : duration / 1000.0);
        return result;
    }

    @PluginMethod
    public void load(PluginCall call) {
        JSArray tracks = call.getArray("tracks");
        long generation = call.getData().optLong("generation");
        int index = call.getInt("index", 0);
        long position = Math.round(call.getData().optDouble("position", 0) * 1000);
        boolean repeat = Boolean.TRUE.equals(call.getBoolean("repeat", false));

        List<MediaItem> items = new ArrayList<>();
        try {
            for (int i = 0; i < tracks.length(); i++) {
                JSONObject track = tracks.getJSONObject(i);
                Uri uri = Uri.parse(track.getString("url"));
                Bundle extras = new Bundle();
                extras.putLong(GENERATION, generation);
                // Capa na notificação e na tela de bloqueio.
                String artwork = track.optString("artwork");
                items.add(new MediaItem.Builder()
                        .setMediaId(track.getString("id"))
                        .setUri(uri)
                        .setRequestMetadata(new MediaItem.RequestMetadata.Builder().setMediaUri(uri).build())
                        .setMediaMetadata(new MediaMetadata.Builder()
                                .setTitle(track.optString("title"))
                                .setArtist(track.optString("channel"))
                                .setArtworkUri(artwork.startsWith("https://") ? Uri.parse(artwork) : null)
                                .setExtras(extras)
                                .build())
                        .build());
            }
        } catch (JSONException | NullPointerException error) {
            call.reject("Fila inválida");
            return;
        }

        askForNotifications();
        withController(call, player -> {
            player.setMediaItems(items, index, position);
            player.setRepeatMode(repeat ? Player.REPEAT_MODE_ONE : Player.REPEAT_MODE_OFF);
            player.prepare();
            player.play();
            call.resolve();
        });
    }

    @PluginMethod
    public void play(PluginCall call) {
        withController(call, player -> {
            if (player.getPlaybackState() == Player.STATE_IDLE) player.prepare();
            if (player.getPlaybackState() == Player.STATE_ENDED) player.seekTo(0);
            player.play();
            call.resolve();
        });
    }

    @PluginMethod
    public void pause(PluginCall call) {
        withController(call, player -> {
            player.pause();
            call.resolve();
        });
    }

    @PluginMethod
    public void seek(PluginCall call) {
        long position = Math.round(call.getData().optDouble("position", 0) * 1000);
        withController(call, player -> {
            player.seekTo(position);
            call.resolve();
        });
    }

    @PluginMethod
    public void setRepeat(PluginCall call) {
        boolean repeat = Boolean.TRUE.equals(call.getBoolean("repeat", false));
        withController(call, player -> {
            player.setRepeatMode(repeat ? Player.REPEAT_MODE_ONE : Player.REPEAT_MODE_OFF);
            call.resolve();
        });
    }

    /** Para e esvazia a fila, o que remove a notificação. */
    @PluginMethod
    public void stop(PluginCall call) {
        withController(call, player -> {
            player.stop();
            player.clearMediaItems();
            call.resolve();
        });
    }

    @PluginMethod
    public void getState(PluginCall call) {
        withController(call, player -> call.resolve(snapshot(player)));
    }

    /** Impede o bloqueio automático enquanto um vídeo está visível tocando. */
    @PluginMethod
    public void keepScreenOn(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        getActivity().runOnUiThread(() -> {
            if (enabled) {
                getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
            call.resolve();
        });
    }

    // Android 13+: pede uma vez; sem a permissão o áudio toca do mesmo jeito.
    private void askForNotifications() {
        if (askedNotifications || Build.VERSION.SDK_INT < 33) return;
        askedNotifications = true;
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(getActivity(),
                    new String[] { Manifest.permission.POST_NOTIFICATIONS }, 4201);
        }
    }

    @Override
    protected void handleOnDestroy() {
        // Solta só o controlador; o serviço segue tocando se estiver em uso.
        if (future != null) {
            MediaController.releaseFuture(future);
            future = null;
        }
    }
}
