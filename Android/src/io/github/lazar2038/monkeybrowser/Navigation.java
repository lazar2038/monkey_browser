package io.github.lazar2038.monkeybrowser;

import java.net.IDN;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.URLEncoder;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/** Only top-level, validated HTTPS URLs can reach either browsing surface. */
final class Navigation {
    static final String LOGIN = "https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fmyaccount.google.com%2F";
    static final String[] NAMES = {"Войти в Google", "Gmail", "Диск", "Документы", "Календарь", "Фото", "YouTube"};
    static final String[] URLS = {LOGIN, "https://mail.google.com/", "https://drive.google.com/",
            "https://docs.google.com/", "https://calendar.google.com/", "https://photos.google.com/",
            "https://www.youtube.com/"};
    private static final Set<String> SERVICES = new HashSet<>(Arrays.asList(
            "myaccount.google.com", "accounts.google.com", "youtube.com", "m.youtube.com",
            "music.youtube.com", "meet.google.com", "contacts.google.com", "keep.google.com",
            "chat.google.com", "accounts.youtube.com", "workspace.google.com"));

    static {
        for (String url : URLS) SERVICES.add(URI.create(url).getHost());
    }

    static boolean useBrowserSession(URI uri) {
        String host = uri.getHost().toLowerCase(Locale.ROOT);
        if (host.endsWith(".")) host = host.substring(0, host.length() - 1);
        return SERVICES.contains(host);
    }

    static URI https(String raw) {
        if (raw == null || raw.indexOf('\\') >= 0) return null;
        try {
            URI uri = new URI(raw);
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getRawAuthority() == null
                    || uri.getRawAuthority().contains("@") || uri.getRawAuthority().contains("%")) return null;
            if (uri.getHost() == null) {
                String authority = uri.getRawAuthority();
                String host = IDN.toASCII(authority, IDN.USE_STD3_ASCII_RULES);
                uri = new URI("https://" + host + raw.substring(8 + authority.length()));
            }
            if (uri.getHost() == null || uri.getPort() > 65535 || uri.getUserInfo() != null) return null;
            return uri;
        } catch (URISyntaxException | IllegalArgumentException invalid) {
            return null;
        }
    }

    static URI address(String text) {
        String input = text.trim();
        if (input.isEmpty()) return null;
        if (input.matches("(?is)^[a-z][a-z0-9+.-]*:.*")
                && !input.matches("(?i)^[a-z0-9.-]+:[0-9]+(?:/.*)?$")) return https(input);
        if (!input.matches("(?s).*\\s.*") && (input.contains(".") || input.startsWith("[")
                || input.equals("localhost") || input.startsWith("localhost:"))) {
            return https("https://" + input);
        }
        try {
            return URI.create("https://www.google.com/search?q=" + URLEncoder.encode(input, "UTF-8"));
        } catch (java.io.UnsupportedEncodingException impossible) {
            throw new AssertionError(impossible);
        }
    }
}
