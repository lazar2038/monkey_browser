// Exercise the actual UIKit layout and targets without opening any account page.
#define main productionMain
#define MB_MAJOR 15
#import "../main.m"
#undef main
#include <assert.h>
#include <stdio.h>
#include <stdlib.h>

@interface TestBrowser : Browser
@property(nonatomic, strong) NSURL *opened;
@end

@implementation TestBrowser
- (void)showService:(NSURL *)url { self.opened = url; }
@end

@interface TestDelegate : UIResponder <UIApplicationDelegate>
@end

@implementation TestDelegate
- (BOOL)application:(UIApplication *)app didFinishLaunchingWithOptions:(NSDictionary *)options {
    TestBrowser *browser = [[TestBrowser alloc] init];
    browser.view.frame = CGRectMake(0, 0, 320, 568);
    [browser viewDidLayoutSubviews];
    assert(browser.web.navigationDelegate == browser);
    assert(!browser.home.hidden);
    assert([browser.googleButton.currentTitle isEqualToString:@"Войти в Google"]);
    assert(CGRectGetMaxX(browser.googleButton.frame) <= browser.view.bounds.size.width);
    assert(CGRectGetMaxX(browser.homeButton.frame) < CGRectGetMinX(browser.googleButton.frame));
    [browser.googleButton sendActionsForControlEvents:UIControlEventTouchUpInside];
    assert([browser.opened.absoluteString isEqualToString:MBGoogleAccount]);
    assert(browser.links.count == MBServiceLinks().count);
    for (NSUInteger i = 0; i < browser.links.count; ++i) {
        UIButton *button = browser.links[i];
        assert(CGRectGetMaxX(button.frame) <= browser.view.bounds.size.width + 0.5);
        assert(CGRectGetMaxY(button.frame) <= browser.home.contentSize.height);
        [button sendActionsForControlEvents:UIControlEventTouchUpInside];
        assert([browser.opened.absoluteString isEqualToString:MBServiceLinks()[i]]);
    }
    browser.address.text = @"accounts.google.com";
    [browser textFieldShouldReturn:browser.address];
    assert([browser.opened.host isEqualToString:@"accounts.google.com"]);
    browser.address.text = @"file:///tmp";
    [browser textFieldShouldReturn:browser.address];
    assert(!browser.message.hidden);
    puts("Mac Catalyst layout and Google button routing passed.");
    exit(0);
}
@end

int main(int argc, char **argv) {
    @autoreleasepool { return UIApplicationMain(argc, argv, nil, @"TestDelegate"); }
}
