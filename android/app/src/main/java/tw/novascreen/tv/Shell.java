package tw.novascreen.tv;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

import android.webkit.WebResourceResponse;

/**
 * 把播放網頁本身（HTML / JS / CSS）存在電視裡。
 * 素材和輪播內容網頁自己會存，但主機關機時電視重開機會連網頁都打不開，所以由 App 補上這一段。
 */
final class Shell {
    private static final Set<String> FILES = new HashSet<>(Arrays.asList("/", "/i18n.js", "/render.js", "/render.css", "/cast.js", "/logo.png"));
    private final File dir;

    Shell(File dir) { this.dir = dir; }

    static boolean handles(String path) { return FILES.contains(path); }

    /**
     * 先向主機拿最新的，拿不到才用存起來的；兩邊都沒有就回傳 null。
     * key 是要帶進新網址的配對金鑰（十六進位），必須比網頁的程式先執行，否則網頁會先去要新的配對碼。
     */
    WebResourceResponse load(String base, String path, String key) {
        File f = new File(dir, "shell" + path.replace('/', '_'));
        File t = new File(dir, f.getName() + ".type");
        try {
            Net.Response r = Net.get(base + path, 4000, 8000, 5 << 20);
            try {
                write(t, r.type.getBytes("UTF-8"));
                write(f, r.body);
            } catch (IOException ignored) {
                // 空間不足也要能播放
            }
            return respond(r.type, withKey(r.body, key));
        } catch (IOException offline) {
            try {
                return respond(new String(read(t), "UTF-8"), withKey(read(f), key));
            } catch (IOException none) {
                return null;
            }
        }
    }

    private static byte[] withKey(byte[] html, String key) throws IOException {
        if (key == null) return html;
        String set = "<head><script>localStorage.setItem('signage-screen-key','" + key + "')</script>";
        return new String(html, "UTF-8").replace("<head>", set).getBytes("UTF-8");
    }

    void clear() {
        File[] all = dir.listFiles();
        if (all != null) for (File f : all) if (f.getName().startsWith("shell_")) f.delete();
    }

    private static WebResourceResponse respond(String type, byte[] body) {
        return new WebResourceResponse(type.split(";")[0].trim(), "utf-8", new ByteArrayInputStream(body));
    }

    private static void write(File f, byte[] data) throws IOException {
        File tmp = new File(f.getPath() + ".tmp");
        try (FileOutputStream o = new FileOutputStream(tmp)) { o.write(data); }
        if (!tmp.renameTo(f)) throw new IOException("rename");
    }

    private static byte[] read(File f) throws IOException {
        try (InputStream in = new FileInputStream(f)) {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
            return o.toByteArray();
        }
    }
}
