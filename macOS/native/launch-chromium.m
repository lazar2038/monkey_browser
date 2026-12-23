#import <AppKit/AppKit.h>
#import <errno.h>
#import <unistd.h>

static BOOL InstallProfileSeed(NSURL *source, NSURL *directory, NSError **error) {
    NSFileManager *files = NSFileManager.defaultManager;
    NSURL *destination = [directory URLByAppendingPathComponent:source.lastPathComponent];
    if ([files fileExistsAtPath:destination.path]) return YES;
    if (![files createDirectoryAtURL:directory withIntermediateDirectories:YES
        attributes:@{NSFilePosixPermissions: @0700} error:error]) return NO;

    // Publish a complete file without overwriting another launch's profile. Lion lacks renamex_np.
    NSURL *temporary = [directory URLByAppendingPathComponent:NSProcessInfo.processInfo.globallyUniqueString];
    if (![files copyItemAtURL:source toURL:temporary error:error]) return NO;
    int status = link(temporary.path.fileSystemRepresentation, destination.path.fileSystemRepresentation);
    int linkError = errno;
    [files removeItemAtURL:temporary error:NULL];
    if (status == 0 || linkError == EEXIST) return YES;
    *error = [NSError errorWithDomain:NSPOSIXErrorDomain code:linkError userInfo:nil];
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
        NSURL *applicationSupport = [[files URLsForDirectory:NSApplicationSupportDirectory
            inDomains:NSUserDomainMask] objectAtIndex:0];
        NSString *testProfile = [NSProcessInfo.processInfo.environment objectForKey:@"MONKEY_BROWSER_TEST_PROFILE"];
#ifdef MONKEY_LION
        // Keep the original profile across product renames.
        NSString *profileName = @"Monkey Browser Lion";
#else
        NSString *profileName = [bundle objectForInfoDictionaryKey:@"CFBundleName"];
#endif
#if defined(MONKEY_LION) || defined(MONKEY_LEGACY_PREFS)
        NSURL *seed = [bundle URLForResource:@"Preferences" withExtension:nil];
        NSString *launchOption = @"--disable-sync";
#else
        NSURL *seed = [bundle URLForResource:@"ServerCertificate" withExtension:nil];
        NSString *launchOption = @"--enable-features=HappyEyeballsV3";
#endif
        NSURL *profile = testProfile.length
            ? [NSURL fileURLWithPath:testProfile isDirectory:YES]
            : [applicationSupport URLByAppendingPathComponent:profileName isDirectory:YES];
        NSURL *defaultProfile = [profile URLByAppendingPathComponent:@"Default" isDirectory:YES];
        BOOL firstLaunch = ![files fileExistsAtPath:[defaultProfile URLByAppendingPathComponent:@"Preferences"].path];
        NSError *error = nil;
        if (!seed || !InstallProfileSeed(seed, defaultProfile, &error)) {
            return ShowError(@"Не удалось подготовить сертификаты Monkey Browser", error);
        }

        NSURL *runtime = [bundle URLForResource:@"Chromium" withExtension:@"app"];
        NSURL *executable = [runtime URLByAppendingPathComponent:@"Contents/MacOS/Chromium"];
        NSURL *start = [bundle URLForResource:@"Start" withExtension:nil];
        NSURL *home = [start URLByAppendingPathComponent:@"welcome.html"];
        NSMutableArray<NSString *> *arguments = [NSMutableArray arrayWithArray:@[
            executable.path, [@"--user-data-dir=" stringByAppendingString:profile.path],
            @"--no-first-run", @"--no-default-browser-check", launchOption,
            [@"--load-extension=" stringByAppendingString:start.path],
            [@"--homepage=" stringByAppendingString:home.absoluteString],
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
        for (NSUInteger i = 0; i < arguments.count; i++) {
            command[i] = (char *)[arguments objectAtIndex:i].fileSystemRepresentation;
        }
        execv(command[0], command);
        int launchError = errno;
        free(command);
        return ShowError(@"Не удалось запустить Monkey Browser",
            [NSError errorWithDomain:NSPOSIXErrorDomain code:launchError userInfo:nil]);
    }
}
