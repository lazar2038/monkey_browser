package io.github.lazar2038.monkeybrowser;

import java.net.URI;

public final class NavigationTest {
    static void check(boolean valid, String message) {
        if (!valid) throw new AssertionError(message);
    }
    public static void main(String[] args) {
        for (String url : Navigation.URLS) {
            URI uri = Navigation.https(url);
            check(uri != null && Navigation.useBrowserSession(uri), url);
        }
        for (String url : new String[]{"https://ACCOUNTS.GOOGLE.COM/", "https://accounts.google.com./",
                "https://myaccount.google.com", "https://docs.google.com/some/path"}) {
            check(Navigation.useBrowserSession(Navigation.https(url)), url);
        }
        for (String url : new String[]{"https://accounts.google.com.example.org", "https://notgoogle.com",
                "https://example.org/?next=https://accounts.google.com"}) {
            check(!Navigation.useBrowserSession(Navigation.https(url)), url);
        }
        for (String bad : new String[]{"file:///sdcard/", "intent://bad", "http://example.org/",
                "https://user@example.org/", "https://evil.com\\@accounts.google.com",
                "javascript:alert(1)", "data:text/html,hi", "https://example.org:88888", ""}) {
            check(Navigation.address(bad) == null, bad);
        }
        check("https://example.org:8443/path".equals(Navigation.address("example.org:8443/path").toString()), "port");
        check("xn--e1afmkfd.xn--p1ai".equals(Navigation.address("пример.рф").getHost()), "IDN");
        check(Navigation.address("поиск в Google").toASCIIString().startsWith("https://www.google.com/search?q=%D0"), "search");
        System.out.println("Navigation tests passed");
    }
}
