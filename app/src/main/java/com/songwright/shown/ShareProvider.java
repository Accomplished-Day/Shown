package com.songwright.shown;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Serves files from this app's private cache "share" and "capture" folders to
 * the app the user picked in a share sheet (per-intent grant only), and gives
 * the camera a writable target for the photo intake. Not browsable: openFile
 * answers granted URIs only.
 */
public class ShareProvider extends ContentProvider {
    @Override public boolean onCreate() { return true; }

    private File fileFor(Uri uri) {
        // content://com.songwright.shown.share/<folder>/<name>
        java.util.List<String> seg = uri.getPathSegments();
        if (seg.size() < 2) return null;
        String folder = seg.get(0), name = seg.get(seg.size() - 1);
        if (name.contains("/") || name.contains("..")) return null;
        File dir = new File(getContext().getCacheDir(), folder);
        return new File(dir, name);
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File f = fileFor(uri);
        if (f == null) throw new FileNotFoundException(String.valueOf(uri));
        if (mode.contains("w")) {
            f.getParentFile().mkdirs();
            return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_WRITE_ONLY
                    | ParcelFileDescriptor.MODE_CREATE | ParcelFileDescriptor.MODE_TRUNCATE);
        }
        if (!f.exists()) throw new FileNotFoundException(f.getPath());
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public Cursor query(Uri uri, String[] p, String s, String[] a, String o) { return null; }
    @Override public String getType(Uri uri) {
        String n = uri.getLastPathSegment();
        if (n != null && n.endsWith(".jpg")) return "image/jpeg";
        if (n != null && n.endsWith(".json")) return "application/json";
        if (n != null && n.endsWith(".ics")) return "text/calendar";
        return "application/octet-stream";
    }
    @Override public Uri insert(Uri uri, ContentValues values) { return null; }
    @Override public int delete(Uri uri, String s, String[] a) { return 0; }
    @Override public int update(Uri uri, ContentValues v, String s, String[] a) { return 0; }
}
