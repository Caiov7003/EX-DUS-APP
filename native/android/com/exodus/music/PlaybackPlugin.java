package com.exodus.music;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.view.WindowManager;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Ponte entre o player em JavaScript e os recursos de reprodução do Android. */
@CapacitorPlugin(name = "ExodusPlayback")
public class PlaybackPlugin extends Plugin {

    private boolean askedNotifications = false;

    /** Mantém o app vivo enquanto o áudio toca em segundo plano. */
    @PluginMethod
    public void start(PluginCall call) {
        askForNotifications();
        Intent intent = new Intent(getContext(), PlaybackService.class);
        intent.putExtra(PlaybackService.EXTRA_TITLE, call.getString("title", ""));
        try {
            ContextCompat.startForegroundService(getContext(), intent);
            call.resolve();
        } catch (RuntimeException error) {
            // O Android pode recusar iniciar um serviço com o app fora da tela.
            call.reject("Não foi possível iniciar a reprodução em segundo plano", error);
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getContext().stopService(new Intent(getContext(), PlaybackService.class));
        call.resolve();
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

    // Android 13+ só mostra a notificação com permissão; o áudio toca mesmo sem ela.
    private void askForNotifications() {
        if (askedNotifications || Build.VERSION.SDK_INT < 33) return;
        askedNotifications = true;
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(getActivity(),
                    new String[] { Manifest.permission.POST_NOTIFICATIONS }, 4201);
        }
    }
}
