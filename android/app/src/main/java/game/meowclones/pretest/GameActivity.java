package game.meowclones.pretest;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import com.google.android.gms.ads.AdListener;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import org.json.JSONObject;

public final class GameActivity extends Activity {
    private static final String GAME = "https://meowclones.web.app/pretest.html";
    private WebView game;
    private AdView banner;
    private RewardedAd reward;
    private boolean loadingReward;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setBackgroundColor(Color.rgb(13, 30, 27));
        layout.setOnApplyWindowInsetsListener((v, insets) -> {
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        setContentView(layout);
        game = new WebView(this);
        game.getSettings().setJavaScriptEnabled(true);
        game.getSettings().setDomStorageEnabled(true);
        game.getSettings().setUserAgentString(game.getSettings().getUserAgentString() + " MeowClonesAdTest/1.0");
        game.getSettings().setAllowFileAccess(false);
        game.getSettings().setAllowContentAccess(false);
        game.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                Uri uri = request.getUrl();
                if ("meow-adtest".equals(uri.getScheme())) {
                    String id = uri.getQueryParameter("id");
                    if (GAME.equals(view.getUrl()) && request.hasGesture() && "reward".equals(uri.getHost())
                            && id != null && id.matches("[a-zA-Z0-9-]{10,48}")) showReward(id);
                    return true;
                }
                if ("https".equals(uri.getScheme()) && "meowclones.web.app".equals(uri.getHost())
                        && "/pretest.html".equals(uri.getPath())) return false;
                if (request.hasGesture() && ("https".equals(uri.getScheme()) || "mailto".equals(uri.getScheme()))) {
                    Intent open = new Intent(Intent.ACTION_VIEW, uri);
                    if (open.resolveActivity(getPackageManager()) != null) startActivity(open);
                }
                return true;
            }
        });
        layout.addView(game, new LinearLayout.LayoutParams(-1, 0, 1));
        TextView status = new TextView(this);
        status.setGravity(Gravity.CENTER);
        status.setTextColor(Color.LTGRAY);
        status.setTextSize(11);
        status.setText("AdMob 테스트 배너 연결 중");
        layout.addView(status);
        FrameLayout slot = new FrameLayout(this);
        int height = Math.round(50 * getResources().getDisplayMetrics().density);
        layout.addView(slot, new LinearLayout.LayoutParams(-1, height));
        banner = new AdView(this);
        banner.setAdSize(AdSize.BANNER);
        banner.setAdUnitId("ca-app-pub-3940256099942544/6300978111");
        slot.addView(banner, new FrameLayout.LayoutParams(-2, -2, Gravity.CENTER));
        banner.setAdListener(new AdListener() {
            @Override public void onAdLoaded() { status.setText("AdMob · 테스트 광고"); }
            @Override public void onAdFailedToLoad(LoadAdError error) {
                status.setText("테스트 광고를 불러올 수 없어요");
                slot.setVisibility(android.view.View.GONE);
            }
        });
        MobileAds.initialize(this, initialization -> runOnUiThread(() -> {
            if (!isDestroyed() && !isFinishing()) {
                banner.loadAd(new AdRequest.Builder().build());
                loadReward();
            }
        }));
        game.loadUrl(GAME);
    }
    private void loadReward() {
        if (loadingReward || reward != null || isDestroyed()) return;
        loadingReward = true;
        RewardedAd.load(this, "ca-app-pub-3940256099942544/5224354917",
                new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
            @Override public void onAdLoaded(RewardedAd ad) { loadingReward = false; reward = ad; }
            @Override public void onAdFailedToLoad(LoadAdError error) { loadingReward = false; }
        });
    }
    private void reply(String id, boolean earned) {
        if (!isDestroyed() && GAME.equals(game.getUrl())) {
            game.evaluateJavascript("window.dispatchEvent(new CustomEvent('meow-ad-result',{detail:{id:"
                    + JSONObject.quote(id) + ",earned:" + earned + "}}))", null);
        }
    }
    private void showReward(String id) {
        if (reward == null) { reply(id, false); loadReward(); return; }
        RewardedAd ad = reward;
        reward = null;
        boolean[] earned = {false};
        ad.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override public void onAdDismissedFullScreenContent() { reply(id, earned[0]); loadReward(); }
            @Override public void onAdFailedToShowFullScreenContent(AdError error) { reply(id, false); loadReward(); }
        });
        ad.show(this, item -> earned[0] = true);
    }
    @Override protected void onPause() { game.onPause(); banner.pause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); game.onResume(); banner.resume(); }
    @Override protected void onDestroy() { banner.destroy(); game.destroy(); super.onDestroy(); }
}
