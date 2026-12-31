package tw.novascreen.tv;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.InputType;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.CompoundButton;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 全螢幕播放 NovaScreen；第一次使用時自動尋找主機。 */
public class MainActivity extends Activity {
    static final String PREFS = "novascreen";
    private static final int MIN_CHROME = 105;           // 播放網頁用到的 CSS container query 需要這個版本
    private static final long RETRY_MS = 10000;
    private static final long WATCH_MS = 60000;
    private static final int LOST_LIMIT = 3;             // 連續幾次找不到主機才重新掃描
    private static final Pattern KEY = Pattern.compile("^\"([0-9a-f]{64})\"$");

    private final Handler ui = new Handler(Looper.getMainLooper());
    private SharedPreferences prefs;
    private Shell shell;
    private FrameLayout root;
    private WebView web;
    private volatile String base = "";   // 目前的主機網址；shouldInterceptRequest 在背景執行緒讀取
    private String restoreKey;           // 主機換 IP 後，要帶過去的配對金鑰
    private boolean oldWebView, ignoreOldWebView;
    private int lost;
    private int generation;              // 換畫面後，讓舊的背景工作結果作廢

    private final Runnable retry = new Runnable() {
        @Override public void run() { if (web != null) web.loadUrl(base + "/"); }
    };
    private final Runnable restart = new Runnable() {
        @Override public void run() { if (web == null) play(); }
    };
    private final Runnable watch = new Runnable() {
        @Override public void run() { watchHost(); }
    };

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        shell = new Shell(getFilesDir());
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        setContentView(root);
        base = prefs.getString("host", "");
        if (base.isEmpty()) showSetup(); else play();
    }

    @Override
    protected void onStart() { super.onStart(); if (web != null) web.onResume(); }

    @Override
    protected void onStop() { if (web != null) web.onPause(); super.onStop(); }

    @Override
    protected void onDestroy() {
        ui.removeCallbacksAndMessages(null);
        reset();
        super.onDestroy();
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) hideBars();
    }

    @SuppressWarnings("deprecation")
    private void hideBars() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    /** 清掉目前畫面。 */
    private void reset() {
        generation++;
        oldWebView = false;
        ui.removeCallbacks(retry);
        ui.removeCallbacks(watch);
        ui.removeCallbacks(restart);
        root.removeAllViews();
        if (web != null) { web.destroy(); web = null; }
    }

    // ---------- 播放 ----------

    private void play() {
        reset();
        WebView w = new WebView(this);
        String ua = w.getSettings().getUserAgentString();
        Matcher m = Pattern.compile("Chrome/(\\d+)").matcher(ua);
        int version = m.find() ? Integer.parseInt(m.group(1)) : 0;
        if (version < MIN_CHROME && !ignoreOldWebView) {
            w.destroy();
            showOldWebView(version);
            return;
        }
        web = w;
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);                    // 配對金鑰與離線內容
        s.setMediaPlaybackRequiresUserGesture(false);    // 影片與投影可以直接出聲播放
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUserAgentString(ua + " NovaScreenTV");
        w.setBackgroundColor(Color.BLACK);
        w.setWebChromeClient(new WebChromeClient() {
            // 影片載入前不要顯示系統預設的播放圖示
            @Override public Bitmap getDefaultVideoPoster() { return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888); }
        });
        w.setWebViewClient(new Client());
        root.addView(w, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        w.requestFocus();
        w.loadUrl(base + "/");
        lost = 0;
        ui.postDelayed(watch, WATCH_MS);
    }

    private boolean onHost(Uri u) {
        Uri b = Uri.parse(base);
        // WebView 會省略預設的 :80，所以分開比對連接埠
        return "http".equals(u.getScheme()) && b.getHost().equalsIgnoreCase(u.getHost()) && b.getPort() == (u.getPort() < 0 ? 80 : u.getPort());
    }

    private final class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!"GET".equals(r.getMethod()) || u.getPath() == null || !Shell.handles(u.getPath()) || !onHost(u)) return null;
            return shell.load(base, u.getPath());
        }

        // 播放畫面不會離開主機；輪播裡的網頁在 iframe 裡，不受影響
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return r.isForMainFrame() && !onHost(r.getUrl());
        }

        @Override
        public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
            if (v != web || !r.isForMainFrame()) return;
            v.loadDataWithBaseURL(null, "<body style='background:#0b0d1a;color:#fff;font:4vmin sans-serif;display:grid;place-content:center;height:90vh;text-align:center'>"
                    + getString(R.string.connecting) + "<br><small style='opacity:.6'>" + base + "</small></body>", "text/html", "utf-8", null);
            ui.removeCallbacks(retry);
            ui.postDelayed(retry, RETRY_MS);
        }

        @Override
        public void onPageFinished(WebView v, String url) {
            if (v != web || restoreKey == null || !onHost(Uri.parse(url))) return;
            String k = restoreKey;
            restoreKey = null;
            v.evaluateJavascript("localStorage.setItem('signage-screen-key','" + k + "');location.reload()", null);
        }

        // 網頁程序當掉（電視記憶體不足）：重新建立，不要停在黑畫面
        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            if (v == web) {
                reset();
                ui.removeCallbacks(restart);
                ui.postDelayed(restart, 3000); // 稍等再重建，避免連續當掉時一直空轉
            }
            return true;
        }
    }

    /** 定時記下配對金鑰；主機換了 IP 就自動找回來，不用重新設定和配對。 */
    private void watchHost() {
        final int gen = generation;
        final WebView w = web;
        if (w == null) return;
        if (w.getUrl() != null && onHost(Uri.parse(w.getUrl()))) {
            w.evaluateJavascript("localStorage.getItem('signage-screen-key')", new ValueCallback<String>() {
                @Override public void onReceiveValue(String v) {
                    Matcher m = KEY.matcher(String.valueOf(v));
                    if (gen == generation && m.matches()) prefs.edit().putString("key", m.group(1)).apply();
                }
            });
        }
        final String current = base;
        final String name = prefs.getString("name", "");
        final boolean scan = lost + 1 >= LOST_LIMIT;
        new Thread(new Runnable() {
            @Override public void run() {
                final Net.Host now = Net.probe(current, 4000);
                Net.Host moved = null;
                if (now == null && scan && !name.isEmpty()) {
                    for (Net.Host h : Net.scan(Uri.parse(current).getPort())) if (h.name.equals(name)) moved = h;
                }
                final Net.Host target = moved;
                ui.post(new Runnable() {
                    @Override public void run() {
                        if (gen != generation) return;
                        if (now != null) {
                            lost = 0;
                            if (!now.name.equals(name)) prefs.edit().putString("name", now.name).apply();
                        } else if (target != null) {
                            restoreKey = prefs.getString("key", null);
                            connect(target);
                            return;
                        } else {
                            lost = scan ? 0 : lost + 1;
                        }
                        ui.postDelayed(watch, WATCH_MS);
                    }
                });
            }
        }).start();
    }

    private void connect(Net.Host h) {
        if (!h.base.equals(base)) shell.clear();
        base = h.base;
        if (restoreKey == null) prefs.edit().remove("key").apply(); // 換成別台主機，舊金鑰不能帶過去
        prefs.edit().putString("host", h.base).putString("name", h.name).apply();
        play();
    }

    // ---------- 設定畫面 ----------

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private LinearLayout page(String title) {
        reset();
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(48), dp(27), dp(48), dp(27)); // 電視邊緣可能被裁切，留安全邊距
        TextView t = text(title, 28);
        box.addView(t);
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.rgb(11, 13, 26));
        scroll.setFillViewport(true);
        scroll.addView(box);
        root.addView(scroll);
        return box;
    }

    private TextView text(String s, int sp) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(Color.WHITE);
        t.setPadding(0, dp(6), 0, dp(6));
        return t;
    }

    private Button button(String s, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextSize(18);
        b.setTextColor(Color.WHITE);
        b.setBackgroundResource(R.drawable.button);
        b.setPadding(dp(20), dp(10), dp(20), dp(10));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, dp(6), 0, dp(6));
        b.setLayoutParams(lp);
        b.setOnClickListener(l);
        return b;
    }

    private void showSetup() {
        final LinearLayout box = page(getString(R.string.setup_title));
        final int gen = generation;
        final TextView status = text(getString(R.string.searching), 18);
        box.addView(status);
        final LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        box.addView(list);
        final Button again = button(getString(R.string.search_again), new View.OnClickListener() {
            @Override public void onClick(View v) { showSetup(); }
        });
        again.setEnabled(false);
        box.addView(again);

        box.addView(text(getString(R.string.manual), 18));
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER_VERTICAL);
        final EditText input = new EditText(this);
        input.setHint("192.168.1.50:8080");
        input.setSingleLine(true);
        input.setTextColor(Color.WHITE);
        input.setHintTextColor(Color.GRAY);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setImeOptions(EditorInfo.IME_ACTION_GO);
        if (!base.isEmpty()) input.setText(base.substring("http://".length()));
        row.addView(input, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        final Button go = button(getString(R.string.connect), new View.OnClickListener() {
            @Override public void onClick(View v) { tryAddress(input.getText().toString(), status); }
        });
        input.setOnEditorActionListener(new TextView.OnEditorActionListener() {
            @Override public boolean onEditorAction(TextView v, int action, KeyEvent e) { return action == EditorInfo.IME_ACTION_GO && go.performClick(); }
        });
        row.addView(go);
        box.addView(row);
        addAutostart(box);

        new Thread(new Runnable() {
            @Override public void run() {
                final List<Net.Host> found = Net.scan(Net.DEFAULT_PORT);
                ui.post(new Runnable() {
                    @Override public void run() {
                        if (gen != generation) return;
                        again.setEnabled(true);
                        status.setText(found.isEmpty() ? R.string.not_found : R.string.choose);
                        for (final Net.Host h : found) {
                            list.addView(button((h.name.isEmpty() ? "NovaScreen" : h.name) + "   " + h.base.substring("http://".length()), new View.OnClickListener() {
                                @Override public void onClick(View v) { connect(h); }
                            }));
                        }
                        if (list.getChildCount() > 0) list.getChildAt(0).requestFocus();
                    }
                });
            }
        }).start();
    }

    private void tryAddress(String typed, final TextView status) {
        final String url = Net.normalize(typed);
        if (url == null) { status.setText(R.string.bad_address); return; }
        final int gen = generation;
        status.setText(R.string.connecting);
        new Thread(new Runnable() {
            @Override public void run() {
                final Net.Host h = Net.probe(url, 5000);
                ui.post(new Runnable() {
                    @Override public void run() {
                        if (gen != generation) return;
                        if (h == null) status.setText(R.string.unreachable); else connect(h);
                    }
                });
            }
        }).start();
    }

    private void addAutostart(LinearLayout box) {
        CheckBox c = new CheckBox(this);
        c.setText(R.string.autostart);
        c.setTextColor(Color.WHITE);
        c.setTextSize(18);
        c.setChecked(prefs.getBoolean("autostart", true));
        c.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() {
            @Override public void onCheckedChanged(CompoundButton b, boolean on) { prefs.edit().putBoolean("autostart", on).apply(); }
        });
        box.addView(c);
        if (Build.VERSION.SDK_INT < 29 || Settings.canDrawOverlays(this)) return;
        final TextView note = text(getString(R.string.overlay_note), 15);
        box.addView(note);
        box.addView(button(getString(R.string.overlay_grant), new View.OnClickListener() {
            @Override public void onClick(View v) {
                try {
                    startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())));
                } catch (RuntimeException e) { // 有些電視沒有這個設定畫面
                    note.setText(getString(R.string.overlay_adb) + "\nadb shell appops set " + getPackageName() + " SYSTEM_ALERT_WINDOW allow");
                }
            }
        }));
    }

    private void showOldWebView(int version) {
        LinearLayout box = page(getString(R.string.old_title));
        oldWebView = true;
        box.addView(text(getString(R.string.old_text, version, MIN_CHROME), 18));
        Button update = button(getString(R.string.old_update), new View.OnClickListener() {
            @Override public void onClick(View v) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.webview")));
                } catch (RuntimeException ignored) {
                    // 沒有 Play 商店
                }
            }
        });
        box.addView(update);
        box.addView(button(getString(R.string.old_continue), new View.OnClickListener() {
            @Override public void onClick(View v) { ignoreOldWebView = true; play(); }
        }));
        update.requestFocus();
    }

    // ---------- 遙控器返回鍵 ----------

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web == null) {
            if (base.isEmpty() || oldWebView) super.onBackPressed(); else play();
            return;
        }
        final AlertDialog d = new AlertDialog.Builder(this).setTitle(R.string.app_name)
                .setItems(new String[]{getString(R.string.menu_resume), getString(R.string.menu_reload), getString(R.string.menu_host), getString(R.string.menu_exit)},
                        new DialogInterface.OnClickListener() {
                            @Override public void onClick(DialogInterface x, int i) {
                                if (i == 1) play();
                                if (i == 2) showSetup();
                                if (i == 3) finish();
                            }
                        }).create();
        d.show();
        // 誤觸遙控器時自動關閉，不要一直蓋住公告
        ui.postDelayed(new Runnable() { @Override public void run() { if (d.isShowing() && !isFinishing()) d.dismiss(); } }, 20000);
    }
}
