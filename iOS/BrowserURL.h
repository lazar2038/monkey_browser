#import <Foundation/Foundation.h>

// This is a website session. The app neither requests OAuth tokens nor reads Safari cookies.
static NSString *const MBGoogleAccount = @"https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fmyaccount.google.com%2F";
static NSArray<NSString *> *MBServiceLinks(void) {
    return @[@"https://mail.google.com/", @"https://drive.google.com/", @"https://www.youtube.com/",
             @"https://docs.google.com/", @"https://calendar.google.com/", @"https://photos.google.com/"];
}

static BOOL MBWebURL(NSURL *url) {
    NSString *scheme = url.scheme.lowercaseString;
    return ([scheme isEqualToString:@"https"] || [scheme isEqualToString:@"http"])
        && url.host.length > 0 && url.user == nil && url.password == nil
        && (!url.port || (url.port.integerValue >= 1 && url.port.integerValue <= 65535));
}

static BOOL MBGoogleService(NSURL *url) {
    NSString *host = url.host.lowercaseString;
    if ([host hasSuffix:@"."]) host = [host substringToIndex:host.length - 1];
    return [@[@"accounts.google.com", @"myaccount.google.com", @"mail.google.com",
              @"drive.google.com", @"docs.google.com", @"photos.google.com",
              @"calendar.google.com", @"meet.google.com", @"gmail.com", @"www.gmail.com",
              @"contacts.google.com", @"keep.google.com", @"chat.google.com", @"workspace.google.com",
              @"youtu.be", @"youtube.com"] containsObject:host ?: @""]
        || [host hasSuffix:@".youtube.com"];
}

static NSURL *MBAddress(NSString *input) {
    NSCharacterSet *spaces = NSCharacterSet.whitespaceAndNewlineCharacterSet;
    NSString *value = [input stringByTrimmingCharactersInSet:spaces];
    if (value.length == 0) return nil;
    if ([value rangeOfString:@"://"].location != NSNotFound) {
        NSURL *url = [NSURL URLWithString:value];
        return MBWebURL(url) ? url : nil;
    }
    if ([value rangeOfCharacterFromSet:spaces].location == NSNotFound) {
        NSURL *url = [NSURL URLWithString:[@"https://" stringByAppendingString:value]];
        if (url.user || url.password) return nil;
        if (MBWebURL(url) && ([url.host rangeOfString:@"."].location != NSNotFound ||
            [url.host isEqualToString:@"localhost"] || [url.host rangeOfString:@":"].location != NSNotFound)) return url;
        if ([value rangeOfString:@":"].location != NSNotFound) return nil;
    }
    NSString *query = [value stringByAddingPercentEncodingWithAllowedCharacters:NSCharacterSet.alphanumericCharacterSet];
    return [NSURL URLWithString:[@"https://www.google.com/search?q=" stringByAppendingString:query]];
}
