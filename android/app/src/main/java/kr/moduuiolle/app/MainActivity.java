package kr.moduuiolle.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.Window;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.ProgressBar;
import android.widget.FrameLayout;

/**
 * 모두의올레 안드로이드 앱.
 * 배포된 주소(Vercel)를 그대로 띄운다. 서버와 DB(Supabase)는 웹과 같은 것을 쓴다.
 * 앱 안에는 키나 비밀번호를 두지 않는다.
 */
public class MainActivity extends Activity {

    static final String HOME = "https://moduui-olle.vercel.app/";
    static final String HOST = "moduui-olle.vercel.app";

    private WebView web;
    private ProgressBar bar;
    private boolean showingError = false;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Window w = getWindow();
        w.setStatusBarColor(Color.parseColor("#0E3B43"));
        w.setNavigationBarColor(Color.parseColor("#F7F5EE"));

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#F7F5EE"));
        web = new WebView(this);
        bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setIndeterminate(true);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        root.addView(bar, new FrameLayout.LayoutParams(-1, 12));
        // 안드로이드 15부터 화면이 상태 표시줄 밑까지 그려지므로 시스템 막대·키보드만큼 띄운다
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                int types = WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime();
                android.graphics.Insets i = insets.getInsets(types);
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            }
            return insets;
        });
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);          // 앱 화면과 로그인(Supabase)에 필요
        s.setDomStorageEnabled(true);          // 로그인 상태·이동 방식 기억
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setTextZoom(100);                    // 글자 크기는 앱 안 '글자 크게'와 기기 설정을 따름
        s.setUserAgentString(s.getUserAgentString() + " ModuuiOlleApp/1");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                if ("https".equals(u.getScheme()) && HOST.equals(u.getHost())) { showingError = false; return false; }
                // 전화(tel:), 지도, 다른 사이트는 휴대폰의 다른 앱으로 연다
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u));
                } catch (ActivityNotFoundException ignored) { }
                return true;
            }

            @Override
            public void onPageStarted(WebView v, String url, Bitmap f) {
                bar.setVisibility(View.VISIBLE);
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                bar.setVisibility(View.GONE);
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError err) {
                if (!req.isForMainFrame()) return;
                showingError = true;
                String html = "<html><head><meta name=viewport content='width=device-width,initial-scale=1'>"
                    + "<style>body{font-family:sans-serif;background:#F7F5EE;color:#0E3B43;padding:40px 24px;line-height:1.6}"
                    + "h1{font-size:24px}button{font-size:18px;font-weight:700;min-height:52px;width:100%;border:0;border-radius:14px;background:#0E3B43;color:#fff;margin-top:16px}</style></head>"
                    + "<body><h1>인터넷에 연결할 수 없어요</h1><p>와이파이나 데이터가 켜져 있는지 확인하고 다시 시도해 주세요. 쉬멍 걸으멍, 천천히 다시 해 봐요.</p>"
                    + "<button onclick=\"location.href='" + HOME + "'\">다시 시도</button></body></html>";
                v.loadDataWithBaseURL(HOME, html, "text/html", "utf-8", null);
            }
        });

        if (saved != null) web.restoreState(saved);
        else web.loadUrl(HOME);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack() && !showingError) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
