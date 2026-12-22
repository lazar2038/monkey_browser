#import <Foundation/Foundation.h>
#import <Security/Security.h>

static SecCertificateRef ParseCertificate(NSString *line) {
    NSData *certificate = [[NSData alloc] initWithBase64EncodedString:line options:0];
    return certificate ? SecCertificateCreateWithData(NULL, (__bridge CFDataRef)certificate) : NULL;
}

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if (argc != 2) return EXIT_FAILURE;
        NSString *hostname = [NSString stringWithUTF8String:argv[1]];
        if (hostname.length == 0 || hostname.length > 253) return EXIT_FAILURE;

        // Standard input contains the pinned root, the leaf, then intermediate certificates.
        NSData *input = [[NSFileHandle fileHandleWithStandardInput] readDataToEndOfFile];
        if (input.length > 384 * 1024) return EXIT_FAILURE;
        NSString *encodedChain = [[NSString alloc] initWithData:input encoding:NSASCIIStringEncoding];
        NSArray<NSString *> *lines = [encodedChain componentsSeparatedByString:@"\n"];
        if (lines.count < 2 || lines.count > 18) return EXIT_FAILURE;

        id root = CFBridgingRelease(ParseCertificate(lines[0]));
        if (!root) return EXIT_FAILURE;
        NSMutableArray *chain = [NSMutableArray array];
        for (NSUInteger index = 1; index < lines.count; index++) {
            id certificate = CFBridgingRelease(ParseCertificate(lines[index]));
            if (!certificate) return EXIT_FAILURE;
            [chain addObject:certificate];
        }

        id ssl = CFBridgingRelease(SecPolicyCreateSSL(true, (__bridge CFStringRef)hostname));
        id revocation = CFBridgingRelease(SecPolicyCreateRevocation(kSecRevocationUseAnyAvailableMethod));
        if (!ssl || !revocation) return EXIT_FAILURE;

        SecTrustRef trust = NULL;
        OSStatus status = SecTrustCreateWithCertificates((__bridge CFArrayRef)chain,
            (__bridge CFArrayRef)@[ssl, revocation], &trust);
        if (status != errSecSuccess || !trust) return EXIT_FAILURE;

        BOOL valid = SecTrustSetAnchorCertificates(trust, (__bridge CFArrayRef)@[root]) == errSecSuccess
            && SecTrustSetAnchorCertificatesOnly(trust, true) == errSecSuccess
            && SecTrustEvaluateWithError(trust, NULL);
        if (valid) {
            NSArray *verifiedChain = CFBridgingRelease(SecTrustCopyCertificateChain(trust));
            valid = verifiedChain.count > 1 && CFEqual((__bridge CFTypeRef)verifiedChain.lastObject,
                (__bridge CFTypeRef)root);
        }
        CFRelease(trust);
        return valid ? EXIT_SUCCESS : EXIT_FAILURE;
    }
}
