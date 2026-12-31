package tw.novascreen.tv;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 區域網路：找主機、讀主機資訊。不使用 Android API，方便單獨測試。 */
final class Net {
    static final int DEFAULT_PORT = 8080;
    private static final Pattern ADDRESS = Pattern.compile("^(?:http://)?([A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?)(?::(\\d{1,5}))?(?:/.*)?$", Pattern.CASE_INSENSITIVE);

    private Net() {}

    static final class Host {
        final String base;  // http://192.168.1.50:8080
        final String name;  // 電腦名稱，用來認出 IP 變了的同一台主機

        Host(String base, String name) { this.base = base; this.name = name; }
    }

    static final class Response {
        final byte[] body;
        final String type;

        Response(byte[] body, String type) { this.body = body; this.type = type; }
    }

    /** 把使用者輸入的「192.168.1.50」「192.168.1.50:8080/admin」統一成網址；看不懂就回傳 null。 */
    static String normalize(String input) {
        Matcher m = ADDRESS.matcher(input == null ? "" : input.trim());
        if (!m.matches()) return null;
        int port = m.group(2) == null ? DEFAULT_PORT : Integer.parseInt(m.group(2));
        if (port < 1 || port > 65535) return null;
        return "http://" + m.group(1).toLowerCase(java.util.Locale.ROOT) + ":" + port;
    }

    static Response get(String url, int connectMs, int readMs, int limit) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        try {
            c.setConnectTimeout(connectMs);
            c.setReadTimeout(readMs);
            c.setUseCaches(false);
            if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
            InputStream in = c.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            for (int n; (n = in.read(buf)) > 0; ) {
                out.write(buf, 0, n);
                if (out.size() > limit) throw new IOException("too large");
            }
            String type = c.getContentType();
            return new Response(out.toByteArray(), type == null ? "" : type);
        } finally {
            c.disconnect();
        }
    }

    /** 確認這個位址真的是 NovaScreen 主機；不是（或連不到）回傳 null。 */
    static Host probe(String base, int connectMs) {
        try {
            String s = new String(get(base + "/api/info", connectMs, 3000, 65536).body, "UTF-8");
            if (!"NovaScreen".equals(field(s, "app")) || s.contains("\"player\":true")) return null;
            String name = field(s, "hostname");
            return new Host(base, name == null ? "" : name);
        } catch (IOException | RuntimeException e) {
            return null;
        }
    }

    private static String field(String json, String key) {
        Matcher m = Pattern.compile("\"" + key + "\"\\s*:\\s*\"([^\"\\\\]*)\"").matcher(json);
        return m.find() ? m.group(1) : null;
    }

    /** 這台電視所在的 /24 網段的所有位址。 */
    static List<String> neighbours() {
        Set<String> out = new LinkedHashSet<>();
        try {
            for (NetworkInterface i : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!i.isUp() || i.isLoopback()) continue;
                for (InetAddress a : Collections.list(i.getInetAddresses())) {
                    if (!(a instanceof Inet4Address) || a.isLinkLocalAddress()) continue;
                    String ip = a.getHostAddress();
                    String prefix = ip.substring(0, ip.lastIndexOf('.') + 1);
                    for (int n = 1; n < 255; n++) out.add(prefix + n);
                }
            }
        } catch (IOException ignored) {
            // 沒有網路：回傳目前找到的
        }
        return new ArrayList<>(out);
    }

    /** 掃描區域網路找主機（會等到掃完，約 5 秒，不可在主執行緒呼叫）。 */
    static List<Host> scan(final int port) {
        final List<Host> found = Collections.synchronizedList(new ArrayList<Host>());
        ExecutorService pool = Executors.newFixedThreadPool(48);
        for (final String ip : neighbours()) {
            pool.execute(new Runnable() {
                @Override public void run() {
                    Host h = probe("http://" + ip + ":" + port, 800);
                    if (h != null) found.add(h);
                }
            });
        }
        pool.shutdown();
        try {
            pool.awaitTermination(30, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        pool.shutdownNow();
        return new ArrayList<>(found);
    }
}
