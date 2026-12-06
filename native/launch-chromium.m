#import <AppKit/AppKit.h>
#import <errno.h>
#import <stdio.h>
#import <unistd.h>

static BOOL InstallCertificates(NSURL *source, NSURL *directory, NSError **error) {
    NSFileManager *files = NSFileManager.defaultManager;
    NSURL *destination = [directory URLByAppendingPathComponent:@"ServerCertificate"];
    if ([files fileExistsAtPath:destination.path]) return YES;
    if (![files createDirectoryAtURL:directory withIntermediateDirectories:YES
        attributes:@{NSFilePosixPermissions: @0700} error:error]) return NO;

    // Chromium opens its profile database exclusively. Publish the seed before launching it.
    NSURL *temporary = [directory URLByAppendingPathComponent:NSUUID.UUID.UUIDString];
    if (![files copyItemAtURL:source toURL:temporary error:error]) return NO;
    int status = renamex_np(temporary.fileSystemRepresentation, destination.fileSystemRepresentation, RENAME_EXCL);
    if (status == 0) return YES;

    int renameError = errno;
    [files removeItemAtURL:temporary error:NULL];
    if (renameError == EEXIST) return YES;
    *error = [NSError errorWithDomain:NSPOSIXErrorDomain code:renameError userInfo:nil];
    return NO;
}

static int ShowError(NSString *message, NSError *error) {
    [NSApplication sharedApplication];
    NSAlert *alert = [[NSAlert alloc] init];
    alert.messageText = message;
    if (error) alert.informativeText = error.localizedDescription;
    [alert runModal];
    return EXIT_FAILURE;
}

int main(int argc, char *argv[]) {
    @autoreleasepool {
        NSBundle *bundle = NSBundle.mainBundle;
        NSFileManager *files = NSFileManager.defaultManager;
        NSURL *applicationSupport = [files URLsForDirectory:NSApplicationSupportDirectory
            inDomains:NSUserDomainMask].firstObject;
        NSString *testProfile = NSProcessInfo.processInfo.environment[@"MONKEY_BROWSER_TEST_PROFILE"];
        NSURL *profile = testProfile.length
            ? [NSURL fileURLWithPath:testProfile isDirectory:YES]
            : [applicationSupport URLByAppendingPathComponent:@"Monkey Browser Preview" isDirectory:YES];
        NSURL *defaultProfile = [profile URLByAppendingPathComponent:@"Default" isDirectory:YES];
        BOOL firstLaunch = ![files fileExistsAtPath:[defaultProfile URLByAppendingPathComponent:@"Preferences"].path];
        NSURL *seed = [bundle URLForResource:@"ServerCertificate" withExtension:nil];
        NSError *error = nil;
        if (!seed || !InstallCertificates(seed, defaultProfile, &error)) {
            return ShowError(@"Не удалось подготовить сертификаты Monkey Browser", error);
        }

        NSURL *runtime = [bundle URLForResource:@"Chromium" withExtension:@"app"];
        NSURL *executable = [runtime URLByAppendingPathComponent:@"Contents/MacOS/Chromium"];
        NSURL *home = [bundle URLForResource:@"welcome" withExtension:@"html"];
        NSMutableArray<NSString *> *arguments = [NSMutableArray arrayWithArray:@[
            executable.path, [@"--user-data-dir=" stringByAppendingString:profile.path],
            @"--no-first-run", @"--no-default-browser-check", @"--enable-features=HappyEyeballsV3",
        ]];
        BOOL opensPage = NO;
        for (int index = 1; index < argc; index++) {
            NSString *argument = [NSString stringWithUTF8String:argv[index]];
            if (!argument.length || [argument hasPrefix:@"--user-data-dir"] || [argument hasPrefix:@"-psn_"]) continue;
            [arguments addObject:argument];
            if (![argument hasPrefix:@"-"]) opensPage = YES;
        }
        if (firstLaunch && !opensPage && home) [arguments addObject:home.absoluteString];

        char **command = calloc(arguments.count + 1, sizeof(char *));
        if (!command) return EXIT_FAILURE;
        for (NSUInteger i = 0; i < arguments.count; i++) command[i] = (char *)arguments[i].fileSystemRepresentation;
        execv(executable.fileSystemRepresentation, command);
        int launchError = errno;
        free(command);
        return ShowError(@"Не удалось запустить Monkey Browser",
            [NSError errorWithDomain:NSPOSIXErrorDomain code:launchError userInfo:nil]);
    }
}
