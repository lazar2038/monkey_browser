package io.github.lazar2038.monkeybrowser;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Insets;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;

import static android.view.ViewGroup.LayoutParams.MATCH_PARENT;
import static android.view.ViewGroup.LayoutParams.WRAP_CONTENT;

public final class BrowserActivity extends Activity {
    private static final int NAVY = 0xff121925, PANEL = 0xff263449, GOLD = 0xfff4c881, WHITE = 0xfff3f4f7;
    private final List<WebView> tabs = new ArrayList<>();
    private BrowserSession session;
    private EditText address;
    private FrameLayout content;
    private View home;
    private WebView current;
    private Button previous, next, reload, tabList;
    private ProgressBar progress;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        session = new BrowserSession(this);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(NAVY);
        if (Build.VERSION.SDK_INT >= 30) configureInsets(root);
        if (Build.VERSION.SDK_INT >= 33) registerBack();
        setContentView(root);
        LinearLayout top = row(root);
        top.setFocusableInTouchMode(true);
        top.addView(button("M", "Домой", v -> showHome(true)), dp(48), dp(48));
        address = new EditText(this);
        address.setSingleLine();
        address.setHint("Адрес или поиск");
        address.setHintTextColor(0xffb8c6d9);
        address.setTextColor(WHITE);
        address.setTextSize(16);
        address.setTextDirection(View.TEXT_DIRECTION_LTR);
        address.setSelectAllOnFocus(true);
        address.setBackground(round(PANEL));
        address.setPadding(dp(12), 0, dp(12), 0);
        address.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        address.setOnFocusChangeListener((view, focused) -> {
            if (!focused && current != null) sync();
        });
        address.setImeOptions(EditorInfo.IME_ACTION_GO | EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        address.setOnEditorActionListener((field, action, event) -> {
            if (action != EditorInfo.IME_ACTION_GO && (event == null || event.getKeyCode() != KeyEvent.KEYCODE_ENTER
                    || event.getAction() != KeyEvent.ACTION_DOWN)) return false;
            navigate(Navigation.address(field.getText().toString()));
            return true;
        });
        top.addView(address, new LinearLayout.LayoutParams(0, dp(44), 1));
        top.addView(button("Google", "Аккаунт и сервисы Google", v -> googleMenu()), WRAP_CONTENT, dp(48));
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        root.addView(progress, MATCH_PARENT, dp(3));
        content = new FrameLayout(this);
        root.addView(content, new LinearLayout.LayoutParams(MATCH_PARENT, 0, 1));
        home = startPage();
        content.addView(home, MATCH_PARENT, MATCH_PARENT);
        LinearLayout bar = row(root);
        previous = button("←", "Назад", v -> back());
        next = button("→", "Вперёд", v -> current.goForward());
        reload = button("↻", "Обновить", v -> current.reload());
        tabList = button("1", "Вкладки", v -> listTabs());
        Button plus = button("+", "Новая вкладка", v -> addTab());
        for (Button control : new Button[]{previous, next, reload, plus, tabList}) {
            bar.addView(control, new LinearLayout.LayoutParams(0, dp(48), 1));
        }
        addTab();
        if (Intent.ACTION_VIEW.equals(getIntent().getAction())) {
            navigate(Navigation.https(getIntent().getDataString()));
        }
    }

    @android.annotation.TargetApi(30)
    private void configureInsets(View root) {
        getWindow().setDecorFitsSystemWindows(false);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            Insets safe = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()
                    | WindowInsets.Type.ime());
            view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
            return WindowInsets.CONSUMED;
        });
    }

    @android.annotation.TargetApi(33)
    private void registerBack() {
        getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
    }

    private LinearLayout row(LinearLayout parent) {
        LinearLayout line = new LinearLayout(this);
        line.setGravity(Gravity.CENTER);
        parent.addView(line, MATCH_PARENT, dp(54));
        return line;
    }

    private GradientDrawable round(int color) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(color);
        shape.setCornerRadius(dp(12));
        return shape;
    }

    private Button button(String label, String description, View.OnClickListener listener) {
        Button b = new Button(this, null, android.R.attr.borderlessButtonStyle);
        b.setText(label);
        b.setTextColor(GOLD);
        b.setTextSize(label.length() == 1 ? 23 : 15);
        b.setAllCaps(false);
        b.setContentDescription(description);
        b.setOnClickListener(listener);
        b.setPadding(dp(8), 0, dp(8), 0);
        b.setMinWidth(0);
        b.setMinimumWidth(0);
        return b;
    }

    private int dp(int size) {
        return Math.round(size * getResources().getDisplayMetrics().density);
    }

    private View startPage() {
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(NAVY);
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setGravity(Gravity.CENTER);
        page.setPadding(dp(20), dp(20), dp(20), dp(20));
        scroll.addView(page, MATCH_PARENT, WRAP_CONTENT);
        ImageView icon = new ImageView(this);
        icon.setImageResource(R.drawable.monkey);
        page.addView(icon, dp(84), dp(84));
        TextView title = new TextView(this);
        title.setText("Monkey Browser");
        title.setTextSize(28);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setTextColor(WHITE);
        title.setPadding(0, dp(8), 0, dp(24));
        page.addView(title, WRAP_CONTENT, WRAP_CONTENT);
        Button login = button(Navigation.NAMES[0], Navigation.NAMES[0], v -> session.open(URI.create(Navigation.LOGIN)));
        login.setTextColor(NAVY);
        login.setBackground(round(GOLD));
        page.addView(login, MATCH_PARENT, dp(50));
        LinearLayout shortcuts = row(page);
        for (int i : new int[]{1, 2, 6}) {
            Button link = button(Navigation.NAMES[i], Navigation.NAMES[i], v -> session.open(URI.create(Navigation.URLS[i])));
            shortcuts.addView(link, new LinearLayout.LayoutParams(0, dp(48), 1));
        }
        TextView note = new TextView(this);
        note.setText("Вход и сервисы Google откроются в защищённой вкладке выбранного браузера. Аккаунт останется в нём.");
        note.setGravity(Gravity.CENTER);
        note.setTextSize(14);
        note.setTextColor(0xffb8c6d9);
        note.setMaxWidth(dp(360));
        page.addView(note);
        return scroll;
    }

    private void googleMenu() {
        AlertDialog.Builder menu = new AlertDialog.Builder(this).setTitle("Google")
                .setItems(Navigation.NAMES, (dialog, i) -> session.open(URI.create(Navigation.URLS[i])))
                .setNegativeButton("Отмена", null);
        URI page = Navigation.https(current.getUrl());
        if (page != null && home.getVisibility() == View.GONE) {
            // Third-party OAuth needs the relying site and Google to share one browser session.
            menu.setNeutralButton("Открыть сайт в браузере", (dialog, i) -> session.open(page));
        }
        menu.show();
    }

    private void navigate(URI uri) {
        if (uri == null) {
            invalid();
            return;
        }
        dismissEditor();
        if (Navigation.useBrowserSession(uri)) {
            sync();
            session.open(uri);
        } else {
            current.loadUrl(uri.toASCIIString());
            showHome(false);
            address.setText(uri.toASCIIString());
        }
    }

    private void dismissEditor() {
        getSystemService(InputMethodManager.class).hideSoftInputFromWindow(address.getWindowToken(), 0);
        address.clearFocus();
    }

    private void invalid() {
        Toast.makeText(this, "Введите корректный HTTPS-адрес или запрос.", Toast.LENGTH_SHORT).show();
    }

    @android.annotation.SuppressLint("SetJavaScriptEnabled")
    private void addTab() {
        if (tabs.size() >= 10) {
            Toast.makeText(this, "Закройте одну из 10 вкладок.", Toast.LENGTH_SHORT).show();
            return;
        }
        WebView tab = new WebView(this);
        WebSettings s = tab.getSettings();
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setGeolocationEnabled(false);
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(tab, false);
        tab.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                URI target = Navigation.https(request.getUrl().toString());
                if (target == null) {
                    if (view == current) invalid();
                    return true;
                }
                if (!Navigation.useBrowserSession(target)) return false;
                if (view == current && home.getVisibility() != View.VISIBLE) {
                    if (request.hasGesture()) session.open(target);
                    else confirmGoogle(target);
                }
                return true;
            }

            @Override public void onPageStarted(WebView view, String url, Bitmap icon) {
                URI target = Navigation.https(url);
                // shouldOverrideUrlLoading does not receive POST navigations.
                if (target == null || Navigation.useBrowserSession(target)) {
                    view.stopLoading();
                    if (target != null && view == current) confirmGoogle(URI.create(Navigation.LOGIN));
                }
                if (view == current) sync();
            }

            @Override public void doUpdateVisitedHistory(WebView view, String url, boolean reload) {
                if (view == current) sync();
            }

            @Override public void onPageFinished(WebView view, String url) {
                if (view == current) sync();
            }
        });
        tab.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view, int percent) {
                if (view == current) refreshProgress(percent);
            }
        });
        tabs.add(tab);
        select(tab);
    }

    private void confirmGoogle(URI uri) {
        new AlertDialog.Builder(this).setTitle("Перейти в Google?")
                .setMessage("Сайт " + uri.getHost() + " откроется в выбранном браузере.")
                .setPositiveButton("Открыть", (dialog, which) -> session.open(uri))
                .setNegativeButton("Отмена", null).show();
    }

    private void listTabs() {
        String[] entries = new String[tabs.size()];
        for (int i = 0; i < tabs.size(); i++) {
            WebView tab = tabs.get(i);
            String label = TextUtils.isEmpty(tab.getTitle()) ? tab.getUrl() : tab.getTitle();
            entries[i] = TextUtils.isEmpty(label) ? "Новая вкладка" : label;
        }
        new AlertDialog.Builder(this).setTitle("Вкладки")
                .setSingleChoiceItems(entries, tabs.indexOf(current), (dialog, i) -> {
                    select(tabs.get(i));
                    dialog.dismiss();
                })
                .setPositiveButton("Новая", (dialog, i) -> addTab())
                .setNegativeButton("Закрыть текущую", (dialog, i) -> closeTab()).show();
    }

    private void select(WebView tab) {
        if (current != null) {
            current.onPause();
            content.removeView(current);
        }
        current = tab;
        content.addView(tab, 0, new FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT));
        tab.onResume();
        showHome(tab.getUrl() == null);
    }

    private void closeTab() {
        WebView closed = current;
        int index = tabs.indexOf(closed);
        tabs.remove(index);
        content.removeView(closed);
        current = null;
        closed.destroy();
        if (tabs.isEmpty()) addTab();
        else select(tabs.get(Math.min(index, tabs.size() - 1)));
    }

    private void showHome(boolean visible) {
        dismissEditor();
        current.setVisibility(visible ? View.GONE : View.VISIBLE);
        home.setVisibility(visible ? View.VISIBLE : View.GONE);
        sync();
    }

    private void refreshProgress(int value) {
        progress.setProgress(value);
        progress.setVisibility(value < 100 && home.getVisibility() == View.GONE ? View.VISIBLE : View.INVISIBLE);
    }

    private void sync() {
        boolean onHome = home.getVisibility() == View.VISIBLE;
        if (!address.hasFocus()) {
            address.setText(onHome ? "" : current.getUrl());
            address.setSelection(0);
        }
        tabList.setText(Integer.toString(tabs.size()));
        boolean canGoBack = onHome ? current.getUrl() != null : current.canGoBack();
        previous.setEnabled(canGoBack || !onHome || tabs.size() > 1);
        next.setEnabled(!onHome && current.canGoForward());
        reload.setEnabled(!onHome);
        for (Button button : new Button[]{previous, next, reload}) button.setAlpha(button.isEnabled() ? 1 : .35f);
        refreshProgress(current.getProgress());
    }

    private void back() {
        if (address.hasFocus()) {
            dismissEditor();
            sync();
        } else if (home.getVisibility() == View.VISIBLE && current.getUrl() != null) showHome(false);
        else if (current.canGoBack()) current.goBack();
        else if (tabs.size() > 1) closeTab();
        else finish();
    }

    @Override public void onBackPressed() {
        back();
    }

    @Override protected void onResume() {
        super.onResume();
        if (current != null) current.onResume();
    }

    @Override protected void onPause() {
        if (current != null) current.onPause();
        super.onPause();
    }

    @Override protected void onDestroy() {
        content.removeAllViews();
        for (WebView tab : tabs) tab.destroy();
        tabs.clear();
        super.onDestroy();
    }
}
