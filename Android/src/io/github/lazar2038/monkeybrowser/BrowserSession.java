package io.github.lazar2038.monkeybrowser;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

import java.net.URI;
import java.util.LinkedHashMap;
import java.util.Map;

/** Launch account pages in a browser-owned Custom Tab, never in our WebView. */
final class BrowserSession {
    private final Activity activity;
    private String provider;

    BrowserSession(Activity activity) {
        this.activity = activity;
    }

    private static Intent view(String url) {
        return new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE);
    }

    void open(URI uri) {
        // Resolve a generic web address, not a Google domain claimed by an installed app.
        Intent probe = view("https://example.org/");
        PackageManager pm = activity.getPackageManager();
        Map<String, String> browsers = new LinkedHashMap<>();
        for (ResolveInfo item : pm.queryIntentActivities(probe, PackageManager.MATCH_DEFAULT_ONLY)) {
            String name = item.activityInfo.packageName;
            if (!name.equals(activity.getPackageName()) && item.activityInfo.exported) {
                browsers.put(name, item.loadLabel(pm).toString());
            }
        }
        ResolveInfo preferred = pm.resolveActivity(probe, PackageManager.MATCH_DEFAULT_ONLY);
        if (preferred != null && browsers.containsKey(preferred.activityInfo.packageName)) {
            provider = preferred.activityInfo.packageName;
        }
        if (browsers.isEmpty()) {
            Toast.makeText(activity, "Для входа установите браузер с поддержкой Google.", Toast.LENGTH_LONG).show();
        } else if (browsers.containsKey(provider)) {
            launch(uri, provider);
        } else {
            String[] packages = browsers.keySet().toArray(new String[0]);
            String[] labels = new String[packages.length];
            for (int i = 0; i < packages.length; i++) {
                labels[i] = browsers.get(packages[i]) + "\n" + packages[i];
            }
            new AlertDialog.Builder(activity).setTitle("Выберите браузер для Google")
                    .setItems(labels, (dialog, index) -> launch(uri, packages[index]))
                    .setNegativeButton("Отмена", null).show();
        }
    }

    private void launch(URI uri, String name) {
        Intent intent = view(uri.toASCIIString()).setPackage(name);
        // CustomTabsIntent.EXTRA_SESSION with a null binder requests an unbound Custom Tab.
        // A browser without Custom Tabs can still handle the standard ACTION_VIEW request.
        Bundle extras = new Bundle();
        extras.putBinder("android.support.customtabs.extra.SESSION", null);
        intent.putExtras(extras);
        try {
            activity.startActivity(intent);
            provider = name;
        } catch (ActivityNotFoundException | SecurityException error) {
            provider = null;
            Toast.makeText(activity, "Выбранный браузер недоступен.", Toast.LENGTH_LONG).show();
        }
    }
}
