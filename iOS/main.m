#import <UIKit/UIKit.h>
#import "BrowserURL.h"

#ifndef MB_MAJOR
#define MB_MAJOR (__ENVIRONMENT_IPHONE_OS_VERSION_MIN_REQUIRED__ / 10000)
#endif

#if MB_MAJOR >= 8
#import <WebKit/WebKit.h>
#endif
#if MB_MAJOR >= 9
#import <SafariServices/SafariServices.h>
#endif

static UIColor *Navy(void) { return [UIColor colorWithRed:0.07 green:0.10 blue:0.15 alpha:1]; }
static UIColor *Gold(void) { return [UIColor colorWithRed:0.96 green:0.79 blue:0.52 alpha:1]; }

#if MB_MAJOR >= 8
@interface Browser : UIViewController <UITextFieldDelegate, WKNavigationDelegate, WKUIDelegate>
@property(nonatomic, strong) WKWebView *web;
#else
@interface Browser : UIViewController <UITextFieldDelegate, UIWebViewDelegate>
@property(nonatomic, strong) UIWebView *web;
#endif
@property(nonatomic, strong) UITextField *address;
@property(nonatomic, strong) UILabel *message;
@property(nonatomic, strong) UIButton *backButton, *nextButton, *homeButton, *reloadButton, *googleButton;
@property(nonatomic, strong) UIScrollView *home;
@property(nonatomic, strong) UILabel *brand, *titleLabel, *caption;
@property(nonatomic, strong) NSArray<UIButton *> *links;
@end

@implementation Browser

- (UIButton *)button:(NSString *)title inView:(UIView *)view action:(SEL)action {
    UIButton *button = [UIButton buttonWithType:UIButtonTypeSystem];
    [button setTitle:title forState:UIControlStateNormal];
    [button setTitleColor:Gold() forState:UIControlStateNormal];
    button.titleLabel.font = [UIFont boldSystemFontOfSize:15];
    [button addTarget:self action:action forControlEvents:UIControlEventTouchUpInside];
    [view addSubview:button];
    return button;
}

- (UILabel *)label:(NSString *)text size:(CGFloat)size inView:(UIView *)parent {
    UILabel *label = [[UILabel alloc] initWithFrame:CGRectZero];
    label.text = text;
    label.font = [UIFont systemFontOfSize:size];
    label.textColor = UIColor.whiteColor;
    label.textAlignment = NSTextAlignmentCenter;
    label.numberOfLines = 0;
    [parent addSubview:label];
    return label;
}

- (UIStatusBarStyle)preferredStatusBarStyle { return UIStatusBarStyleLightContent; }

- (void)viewDidLoad {
    [super viewDidLoad];
    self.view.backgroundColor = Navy();
    self.address = [[UITextField alloc] initWithFrame:CGRectZero];
    self.address.delegate = self;
    self.address.placeholder = @"Поиск или адрес";
    self.address.accessibilityLabel = @"Адресная строка";
    self.address.borderStyle = UITextBorderStyleRoundedRect;
    self.address.clearButtonMode = UITextFieldViewModeWhileEditing;
    self.address.returnKeyType = UIReturnKeyGo;
    self.address.keyboardType = UIKeyboardTypeWebSearch;
    self.address.autocorrectionType = UITextAutocorrectionTypeNo;
    self.address.autocapitalizationType = UITextAutocapitalizationTypeNone;
    [self.view addSubview:self.address];

#if MB_MAJOR >= 8
    self.web = [[WKWebView alloc] initWithFrame:CGRectZero configuration:[[WKWebViewConfiguration alloc] init]];
    self.web.navigationDelegate = self;
    self.web.UIDelegate = self;
    self.web.allowsBackForwardNavigationGestures = YES;
#else
    self.web = [[UIWebView alloc] initWithFrame:CGRectZero];
    self.web.delegate = self;
    self.web.scalesPageToFit = YES;
#endif
    [self.view addSubview:self.web];
    self.home = [[UIScrollView alloc] initWithFrame:CGRectZero];
    self.home.backgroundColor = Navy();
    [self.view addSubview:self.home];
    self.brand = [self label:@"M" size:34 inView:self.home];
    self.brand.font = [UIFont boldSystemFontOfSize:34];
    self.brand.backgroundColor = Gold();
    self.brand.textColor = Navy();
    self.titleLabel = [self label:@"Monkey Browser" size:26 inView:self.home];
    self.titleLabel.font = [UIFont boldSystemFontOfSize:26];
#if MB_MAJOR >= 9
    NSString *hint = @"Аккаунт и сервисы Google откроются в отдельном окне Safari внутри приложения.";
#else
    NSString *hint = @"Аккаунт и сервисы Google откроются в Safari.";
#endif
#if MB_MAJOR < 15
    hint = [hint stringByAppendingString:@" На устаревшей iOS вход может быть недоступен. Не вводите конфиденциальные данные."];
#endif
    self.caption = [self label:hint size:14 inView:self.home];
    self.caption.textColor = [UIColor colorWithWhite:0.8 alpha:1];
    self.links = @[[self button:@"Gmail" inView:self.home action:@selector(service:)],
                   [self button:@"Диск" inView:self.home action:@selector(service:)],
                   [self button:@"YouTube" inView:self.home action:@selector(service:)],
                   [self button:@"Документы" inView:self.home action:@selector(service:)],
                   [self button:@"Календарь" inView:self.home action:@selector(service:)],
                   [self button:@"Фото" inView:self.home action:@selector(service:)]];
    self.reloadButton = [self button:@"↻" inView:self.view action:@selector(reload)];
    self.reloadButton.accessibilityLabel = @"Обновить";
    self.backButton = [self button:@"‹" inView:self.view action:@selector(back)];
    self.backButton.accessibilityLabel = @"Назад";
    self.nextButton = [self button:@"›" inView:self.view action:@selector(forward)];
    self.nextButton.accessibilityLabel = @"Вперёд";
    self.backButton.titleLabel.font = self.nextButton.titleLabel.font = [UIFont systemFontOfSize:34];
    self.reloadButton.titleLabel.font = [UIFont systemFontOfSize:26];
    self.homeButton = [self button:@"Домой" inView:self.view action:@selector(toggleHome)];
    self.googleButton = [self button:@"Войти в Google" inView:self.view action:@selector(account)];
    [self.googleButton setTitleColor:Navy() forState:UIControlStateNormal];
    self.googleButton.backgroundColor = Gold();
    self.message = [self label:@"" size:14 inView:self.view];
    self.message.backgroundColor = Navy();
    self.message.hidden = YES;
    [self refresh];
}

- (void)viewDidLayoutSubviews {
    [super viewDidLayoutSubviews];
    CGRect frame = self.view.bounds;
#if MB_MAJOR >= 11
    frame = UIEdgeInsetsInsetRect(frame, self.view.safeAreaInsets);
#else
    frame = UIEdgeInsetsInsetRect(frame, UIEdgeInsetsMake(self.topLayoutGuide.length, 0, self.bottomLayoutGuide.length, 0));
#endif
    CGFloat width = frame.size.width, x = frame.origin.x, y = frame.origin.y;
    self.address.frame = CGRectMake(x + 10, y + 5, width - 58, 38);
    self.reloadButton.frame = CGRectMake(x + width - 46, y + 2, 44, 44);
    self.home.frame = self.web.frame = CGRectMake(x, y + 48, width, MAX(1, frame.size.height - 104));
    self.message.frame = CGRectMake(x, y + 48, width, 50);
    CGFloat bottom = CGRectGetMaxY(frame) - 50;
    CGFloat actionWidth = MIN(156, width * 0.45);
    self.backButton.frame = CGRectMake(x, bottom, 45, 44);
    self.nextButton.frame = CGRectMake(x + 45, bottom, 45, 44);
    self.homeButton.frame = CGRectMake(x + 90, bottom, width - 100 - actionWidth, 44);
    self.googleButton.frame = CGRectMake(x + width - actionWidth - 8, bottom, actionWidth, 44);
    CGFloat subtitleWidth = MIN(344, width - 40);
    CGFloat lines = [self.caption sizeThatFits:CGSizeMake(subtitleWidth, 300)].height + 4;
    CGFloat top = MAX(18, (self.home.bounds.size.height - lines - 236) / 2);
    self.brand.frame = CGRectMake((width - 60) / 2, top, 60, 60);
    self.titleLabel.frame = CGRectMake(0, top + 72, width, 36);
    self.caption.frame = CGRectMake((width - subtitleWidth) / 2, top + 118, subtitleWidth, lines);
    CGFloat buttonWidth = MIN(112, width / 3);
    for (NSUInteger index = 0; index < self.links.count; ++index) {
        self.links[index].frame = CGRectMake((width - 3 * buttonWidth) / 2 + (index % 3) * buttonWidth,
                                             top + 132 + lines + (index / 3) * 44, buttonWidth, 44);
    }
    self.home.contentSize = CGSizeMake(width, top + 236 + lines);
}

- (NSURL *)currentURL {
#if MB_MAJOR >= 8
    return self.web.URL;
#else
    return self.web.request.URL;
#endif
}

- (void)refresh {
    BOOL browsing = self.home.hidden;
    self.backButton.enabled = self.web.canGoBack || (!browsing && self.currentURL != nil);
    self.nextButton.enabled = browsing && self.web.canGoForward;
    self.reloadButton.enabled = browsing;
    [self.homeButton setTitle:(!browsing && self.currentURL ? @"К сайту" : @"Домой") forState:UIControlStateNormal];
    if (!self.address.isEditing) self.address.text = browsing ? self.currentURL.absoluteString : @"";
}

- (void)toggleHome {
    [self.address resignFirstResponder];
    self.message.hidden = YES;
    self.home.hidden = !self.home.hidden && self.currentURL != nil;
    [self refresh];
}

- (void)back {
    if (!self.home.hidden) [self toggleHome];
    else [self.web goBack];
}
- (void)forward { [self.web goForward]; }
- (void)reload { self.message.hidden = YES; [self.web reload]; }

- (void)showMessage:(NSString *)text {
    self.message.text = text;
    self.message.hidden = NO;
}

- (void)showService:(NSURL *)url {
    [self.address resignFirstResponder];
    if (![url.scheme.lowercaseString isEqualToString:@"https"] || !MBWebURL(url) ||
        !MBGoogleService(url) || (url.port && url.port.integerValue != 443)) {
        [self showMessage:@"Для Google нужен защищённый адрес HTTPS."];
        return;
    }
    self.message.hidden = YES;
    [self refresh];
#if MB_MAJOR >= 9
    if (!self.presentedViewController) {
        SFSafariViewController *safari = [[SFSafariViewController alloc] initWithURL:url];
        safari.modalPresentationStyle = UIModalPresentationFullScreen;
        [self presentViewController:safari animated:YES completion:nil];
    }
#else
    if (![UIApplication.sharedApplication openURL:url]) [self showMessage:@"Не удалось открыть Safari."];
#endif
}

- (void)account { [self showService:[NSURL URLWithString:MBGoogleAccount]]; }

- (void)service:(UIButton *)button {
    NSUInteger index = [self.links indexOfObjectIdenticalTo:button];
    if (index != NSNotFound) [self showService:[NSURL URLWithString:MBServiceLinks()[index]]];
}

- (void)textFieldDidBeginEditing:(UITextField *)field {
    self.message.hidden = YES;
    [field selectAll:nil];
}

- (BOOL)textFieldShouldReturn:(UITextField *)field {
    [field resignFirstResponder];
    NSURL *url = MBAddress(field.text);
    if (!url) { [self showMessage:@"Введите адрес сайта или поисковый запрос."]; return YES; }
    if (MBGoogleService(url)) { [self showService:url]; return YES; }
    self.home.hidden = YES;
    self.message.hidden = YES;
    [self.web loadRequest:[NSURLRequest requestWithURL:url]];
    [self refresh];
    self.address.text = url.absoluteString;
    return YES;
}

- (void)loadFailed:(NSError *)error {
    [self refresh];
    if (error.code != NSURLErrorCancelled && self.home.hidden) {
        [self showMessage:@"Не удалось загрузить страницу. Проверьте адрес и соединение."];
    }
}

#if MB_MAJOR >= 8
- (void)webView:(WKWebView *)view decidePolicyForNavigationAction:(WKNavigationAction *)action
        decisionHandler:(void (^)(WKNavigationActionPolicy))reply {
    NSURL *url = action.request.URL;
    BOOL top = !action.targetFrame || action.targetFrame.isMainFrame;
    if (MBGoogleService(url)) {
        reply(WKNavigationActionPolicyCancel);
        if (top) [self showService:url];
    } else if (!top || MBWebURL(url)) {
        reply(WKNavigationActionPolicyAllow);
    } else {
        reply(WKNavigationActionPolicyCancel);
    }
}
- (WKWebView *)webView:(WKWebView *)view createWebViewWithConfiguration:(WKWebViewConfiguration *)configuration
        forNavigationAction:(WKNavigationAction *)action windowFeatures:(WKWindowFeatures *)features {
    if (!action.targetFrame && MBWebURL(action.request.URL)) [view loadRequest:action.request];
    return nil;
}
- (void)webView:(WKWebView *)view didStartProvisionalNavigation:(WKNavigation *)navigation {
    self.message.hidden = YES;
    [self refresh];
}
- (void)webView:(WKWebView *)view didCommitNavigation:(WKNavigation *)navigation { [self refresh]; }
- (void)webView:(WKWebView *)view didFinishNavigation:(WKNavigation *)navigation { [self refresh]; }
- (void)webView:(WKWebView *)view didFailProvisionalNavigation:(WKNavigation *)navigation withError:(NSError *)error {
    [self loadFailed:error];
}
- (void)webView:(WKWebView *)view didFailNavigation:(WKNavigation *)navigation withError:(NSError *)error {
    [self loadFailed:error];
}
#else
- (BOOL)webView:(UIWebView *)view shouldStartLoadWithRequest:(NSURLRequest *)request navigationType:(UIWebViewNavigationType)type {
    BOOL main = [request.URL isEqual:request.mainDocumentURL];
    if (MBGoogleService(request.URL)) {
        if (main) [self showService:request.URL];
        return NO;
    }
    return !main || MBWebURL(request.URL);
}
- (void)webViewDidStartLoad:(UIWebView *)view { self.message.hidden = YES; [self refresh]; }
- (void)webViewDidFinishLoad:(UIWebView *)view { [self refresh]; }
- (void)webView:(UIWebView *)view didFailLoadWithError:(NSError *)error { [self loadFailed:error]; }
#endif

@end

@interface AppDelegate : UIResponder <UIApplicationDelegate>
@property(nonatomic, strong) UIWindow *window;
@end

@implementation AppDelegate
- (BOOL)application:(UIApplication *)app didFinishLaunchingWithOptions:(NSDictionary *)options {
#if MB_MAJOR < 13
    self.window = [[UIWindow alloc] initWithFrame:UIScreen.mainScreen.bounds];
    self.window.rootViewController = [[Browser alloc] init];
    [self.window makeKeyAndVisible];
#endif
    return YES;
}
@end

#if MB_MAJOR >= 13
@interface SceneDelegate : UIResponder <UIWindowSceneDelegate>
@property(nonatomic, strong) UIWindow *window;
@end

@implementation SceneDelegate
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options {
    self.window = [[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene];
    self.window.rootViewController = [[Browser alloc] init];
    [self.window makeKeyAndVisible];
}
@end
#endif

int main(int argc, char **argv) {
    @autoreleasepool {
        return UIApplicationMain(argc, argv, nil, NSStringFromClass([AppDelegate class]));
    }
}
