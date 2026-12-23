#import "../BrowserURL.h"
#include <assert.h>
#include <stdio.h>

int main(void) {
    @autoreleasepool {
        assert(MBAddress(@"\n ") == nil);
        assert(MBAddress(@"javascript:alert(1)") == nil);
        assert(MBAddress(@"file:///x") == nil);
        assert(MBAddress(@"data:text/html,hello") == nil);
        assert(MBAddress(@"https://accounts.google.com@example.org") == nil);
        assert(MBAddress(@"https://example.org:password@example.net") == nil);
        assert(MBAddress(@"https://accounts.google.com:99999/") == nil);
        assert([MBAddress(@"  EXAMPLE.org ").scheme isEqualToString:@"https"]);
        assert([MBAddress(@"localhost:8080").port integerValue] == 8080);
        assert([MBAddress(@"http://example.org/").scheme isEqualToString:@"http"]);
        NSURL *search = MBAddress(@"А & Б? #1");
        assert([search.host isEqualToString:@"www.google.com"]);
        assert([search.query.stringByRemovingPercentEncoding isEqualToString:@"q=А & Б? #1"]);
        assert([search.query rangeOfString:@"&"].location == NSNotFound);
        assert(MBGoogleService(MBAddress(MBGoogleAccount)));
        assert([MBAddress(MBGoogleAccount).path isEqualToString:@"/ServiceLogin"]);
        assert(MBServiceLinks().count == 6);
        assert(MBGoogleService(MBAddress(@"https://ACCOUNTS.Google.com./")));
        assert(MBGoogleService(MBAddress(@"https://m.youtube.com/")));
        assert(!MBGoogleService(MBAddress(@"https://accounts.google.com.example.net/")));
        assert(!MBGoogleService(MBAddress(@"https://notyoutube.com/")));
        for (NSString *link in MBServiceLinks()) {
            assert(MBGoogleService(MBAddress(link)));
            assert([MBAddress(link).scheme isEqualToString:@"https"]);
        }
        puts("iOS browser address and service routing tests passed.");
    }
    return 0;
}
