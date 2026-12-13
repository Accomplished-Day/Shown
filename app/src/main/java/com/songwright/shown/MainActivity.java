package com.songwright.shown;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Shown — a thin native shell around an offline WebView app.
 * The shell does only what a page cannot: pick/photograph an image and hand
 * its bytes to the page (which seals them), share finished text/files out
 * through the Android share sheet, save a file where the owner chooses, and
 * print. All case data lives in the page's on-device storage.
 */
public class MainActivity extends Activity {

    private WebView webView;
    private ValueCallback<Uri[]> fileCallback;
    private static final int REQ_PICK_IMAGE = 2001;
    private static final int REQ_FILE_CHOOSER = 2002;
    private static final int REQ_SAVE_DOC = 2003;
    private Uri pendingCaptureUri;
    private byte[] pendingSaveBytes;
    private String pendingSaveMime;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        webView.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        webView.setBackgroundColor(Color.rgb(18, 16, 9));
        setContentView(webView);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setTextZoom(100);

        webView.addJavascriptInterface(new ShownBridge(), "ShownBridge");
        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb,
                                             FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                try {
                    startActivityForResult(params.createIntent(), REQ_FILE_CHOOSER);
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });

        webView.loadUrl("file:///android_asset/www/index.html");
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);

        if (requestCode == REQ_FILE_CHOOSER) {
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int n = data.getClipData().getItemCount();
                    results = new Uri[n];
                    for (int i = 0; i < n; i++) results[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
            }
            if (fileCallback != null) { fileCallback.onReceiveValue(results); fileCallback = null; }
            return;
        }

        if (requestCode == REQ_PICK_IMAGE) {
            Uri chosen = null;
            if (resultCode == RESULT_OK) {
                if (data != null && data.getData() != null) chosen = data.getData();
                else if (pendingCaptureUri != null) chosen = pendingCaptureUri;
            }
            pendingCaptureUri = null;
            if (chosen == null) { deliverPickedImage(null); return; }
            final Uri uri = chosen;
            new Thread(() -> {
                try {
                    byte[] raw;
                    try (InputStream in = getContentResolver().openInputStream(uri)) {
                        raw = readAll(in);
                    }
                    /* The page seals the photograph it displays. Display at a
                     * sane size keeps the on-device vault honest; the bytes
                     * handed over are re-encoded whole-frame — nothing is
                     * cropped. The hash the page computes is over exactly
                     * these bytes, so seal and picture always agree. */
                    Bitmap bmp = BitmapFactory.decodeByteArray(raw, 0, raw.length);
                    byte[] out = raw;
                    if (bmp != null) {
                        int max = 2048;
                        if (bmp.getWidth() > max || bmp.getHeight() > max) {
                            float k = Math.min((float) max / bmp.getWidth(), (float) max / bmp.getHeight());
                            bmp = Bitmap.createScaledBitmap(bmp, Math.round(bmp.getWidth() * k), Math.round(bmp.getHeight() * k), true);
                        }
                        ByteArrayOutputStream bos = new ByteArrayOutputStream();
                        bmp.compress(Bitmap.CompressFormat.JPEG, 88, bos);
                        out = bos.toByteArray();
                    }
                    String dataUrl = "data:image/jpeg;base64," + Base64.encodeToString(out, Base64.NO_WRAP);
                    JSONObject obj = new JSONObject();
                    obj.put("dataUrl", dataUrl);
                    deliverPickedImage(obj.toString());
                } catch (Exception e) {
                    deliverPickedImage(null);
                }
            }).start();
            return;
        }

        if (requestCode == REQ_SAVE_DOC) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null && pendingSaveBytes != null) {
                try (OutputStream os = getContentResolver().openOutputStream(data.getData())) {
                    os.write(pendingSaveBytes);
                } catch (Exception ignored) {}
            }
            pendingSaveBytes = null; pendingSaveMime = null;
        }
    }

    private static byte[] readAll(InputStream in) throws Exception {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[64 * 1024];
        int n;
        while ((n = in.read(buf)) != -1) bos.write(buf, 0, n);
        return bos.toByteArray();
    }

    private void deliverPickedImage(String json) {
        runOnUiThread(() -> webView.evaluateJavascript(
                "window.onPickedImage && window.onPickedImage("
                        + (json == null ? "null" : JSONObject.quote(json)) + ")", null));
    }

    public class ShownBridge {

        /** Gallery/documents picker + camera, in one chooser. */
        @JavascriptInterface
        public void pickImage() {
            runOnUiThread(() -> {
                File dir = new File(getCacheDir(), "capture");
                dir.mkdirs();
                File target = new File(dir, "intake-" + System.currentTimeMillis() + ".jpg");
                pendingCaptureUri = Uri.parse("content://com.songwright.shown.share/capture/" + target.getName());

                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType("image/*");

                Intent camera = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                camera.putExtra(MediaStore.EXTRA_OUTPUT, pendingCaptureUri);
                camera.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);

                Intent chooser = Intent.createChooser(pick, "Photograph or choose the page");
                chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{camera});
                try {
                    startActivityForResult(chooser, REQ_PICK_IMAGE);
                } catch (Exception e) {
                    deliverPickedImage(null);
                }
            });
        }

        @JavascriptInterface
        public void shareText(String title, String text) {
            runOnUiThread(() -> {
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_SUBJECT, title);
                send.putExtra(Intent.EXTRA_TEXT, text);
                startActivity(Intent.createChooser(send, title));
            });
        }

        @JavascriptInterface
        public void shareFile(String name, String mime, String content) {
            runOnUiThread(() -> {
                try {
                    File dir = new File(getCacheDir(), "share");
                    dir.mkdirs();
                    File f = new File(dir, name.replaceAll("[^A-Za-z0-9._-]", "_"));
                    try (FileOutputStream fos = new FileOutputStream(f)) {
                        fos.write(content.getBytes("UTF-8"));
                    }
                    Uri uri = Uri.parse("content://com.songwright.shown.share/share/" + f.getName());
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType(mime);
                    send.putExtra(Intent.EXTRA_STREAM, uri);
                    send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(send, name));
                } catch (Exception ignored) {}
            });
        }

        /** Save a file where the owner chooses (the binder, the calendar). */
        @JavascriptInterface
        public void saveFile(String name, String mime, String content) {
            runOnUiThread(() -> {
                try {
                    pendingSaveBytes = content.getBytes("UTF-8");
                    pendingSaveMime = mime;
                    Intent create = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    create.addCategory(Intent.CATEGORY_OPENABLE);
                    create.setType(mime);
                    create.putExtra(Intent.EXTRA_TITLE, name);
                    startActivityForResult(create, REQ_SAVE_DOC);
                } catch (Exception e) {
                    pendingSaveBytes = null; pendingSaveMime = null;
                }
            });
        }

        @JavascriptInterface
        public void printPage() {
            runOnUiThread(() -> {
                PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                if (pm != null) {
                    pm.print("Shown", webView.createPrintDocumentAdapter("Shown"),
                            new PrintAttributes.Builder().build());
                }
            });
        }
    }
}
