package com.exodus.music;

import android.Manifest;
import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** Músicas guardadas no aparelho: biblioteca do Android e seletor de arquivos. */
@CapacitorPlugin(name = "ExodusLocalMusic", permissions = {
        @Permission(alias = "audio", strings = { Manifest.permission.READ_MEDIA_AUDIO }),
        @Permission(alias = "storage", strings = { Manifest.permission.READ_EXTERNAL_STORAGE })
})
public class LocalMusicPlugin extends Plugin {

    private static final int LIMIT = 1000;

    // Android 13 trocou a permissão de armazenamento por uma só de áudio.
    private static String alias() {
        return Build.VERSION.SDK_INT >= 33 ? "audio" : "storage";
    }

    /** Com prompt=false só lista se a permissão já tiver sido dada. */
    @PluginMethod
    public void listDeviceMusic(PluginCall call) {
        if (getPermissionState(alias()) == PermissionState.GRANTED) {
            list(call);
        } else if (Boolean.TRUE.equals(call.getBoolean("prompt", false))) {
            requestPermissionForAlias(alias(), call, "permissionAnswered");
        } else {
            resolveList(call, false, new JSArray());
        }
    }

    @PermissionCallback
    private void permissionAnswered(PluginCall call) {
        if (getPermissionState(alias()) == PermissionState.GRANTED) list(call);
        else resolveList(call, false, new JSArray());
    }

    private static void resolveList(PluginCall call, boolean granted, JSArray tracks) {
        JSObject result = new JSObject();
        result.put("granted", granted);
        result.put("tracks", tracks);
        call.resolve(result);
    }

    private void list(PluginCall call) {
        Uri collection = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;
        String[] columns = {
                MediaStore.Audio.Media._ID,
                MediaStore.Audio.Media.TITLE,
                MediaStore.Audio.Media.ARTIST,
                MediaStore.Audio.Media.ALBUM
        };
        JSArray tracks = new JSArray();
        try (Cursor cursor = getContext().getContentResolver().query(collection, columns,
                MediaStore.Audio.Media.IS_MUSIC + " != 0", null,
                MediaStore.Audio.Media.TITLE + " COLLATE NOCASE ASC")) {
            while (cursor != null && cursor.moveToNext() && tracks.length() < LIMIT) {
                JSObject track = new JSObject();
                track.put("url", ContentUris.withAppendedId(collection, cursor.getLong(0)).toString());
                track.put("title", cursor.getString(1));
                track.put("artist", cursor.getString(2));
                track.put("album", cursor.getString(3));
                tracks.put(track);
            }
        } catch (RuntimeException error) {
            call.reject("Não foi possível ler a biblioteca", error);
            return;
        }
        resolveList(call, true, tracks);
    }

    /** Seletor do Android: não exige permissão e alcança Downloads e nuvem. */
    @PluginMethod
    public void pickAudioFiles(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("audio/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        startActivityForResult(call, intent, "filesPicked");
    }

    @ActivityCallback
    private void filesPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSArray tracks = new JSArray();
        Intent data = result.getData();
        if (result.getResultCode() == Activity.RESULT_OK && data != null) {
            if (data.getClipData() != null) {
                for (int i = 0; i < data.getClipData().getItemCount(); i++) {
                    addFile(tracks, data.getClipData().getItemAt(i).getUri());
                }
            } else if (data.getData() != null) {
                addFile(tracks, data.getData());
            }
        }
        JSObject response = new JSObject();
        response.put("tracks", tracks);
        call.resolve(response);
    }

    private void addFile(JSArray tracks, Uri uri) {
        ContentResolver resolver = getContext().getContentResolver();
        try {
            // Mantém o acesso depois que o app é fechado.
            resolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (SecurityException error) {
            // Alguns provedores só liberam o arquivo para a sessão atual.
        }
        String name = null;
        try (Cursor cursor = resolver.query(uri,
                new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) name = cursor.getString(0);
        } catch (RuntimeException error) {
            // Sem nome o app mostra "Sem nome".
        }
        JSObject track = new JSObject();
        track.put("url", uri.toString());
        track.put("name", name);
        tracks.put(track);
    }
}
