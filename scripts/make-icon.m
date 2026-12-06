#import <AppKit/AppKit.h>

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if (argc != 2) return EXIT_FAILURE;
        NSString *directory = [NSString stringWithUTF8String:argv[1]];
        if (![[NSFileManager defaultManager] createDirectoryAtPath:directory
            withIntermediateDirectories:YES attributes:nil error:NULL]) return EXIT_FAILURE;

        NSColor *navy = [NSColor colorWithSRGBRed:0.071 green:0.098 blue:0.145 alpha:1];
        NSColor *amber = [NSColor colorWithSRGBRed:0.957 green:0.784 blue:0.506 alpha:1];
        for (NSNumber *dimension in @[@16, @32, @128, @256, @512]) {
            NSInteger size = dimension.integerValue;
            for (NSInteger scale = 1; scale <= 2; scale++) {
                NSInteger pixels = size * scale;
                NSBitmapImageRep *bitmap = [[NSBitmapImageRep alloc] initWithBitmapDataPlanes:NULL
                    pixelsWide:pixels pixelsHigh:pixels bitsPerSample:8 samplesPerPixel:4
                    hasAlpha:YES isPlanar:NO colorSpaceName:NSDeviceRGBColorSpace bytesPerRow:0 bitsPerPixel:0];
                if (!bitmap) return EXIT_FAILURE;
                [NSGraphicsContext saveGraphicsState];
                [NSGraphicsContext setCurrentContext:[NSGraphicsContext graphicsContextWithBitmapImageRep:bitmap]];
                NSAffineTransform *transform = [NSAffineTransform transform];
                [transform scaleBy:(CGFloat)pixels / 1024.0];
                [transform concat];

                [navy setFill];
                [[NSBezierPath bezierPathWithRoundedRect:NSMakeRect(64, 64, 896, 896) xRadius:212 yRadius:212] fill];
                [amber setFill];
                [[NSBezierPath bezierPathWithRoundedRect:NSMakeRect(262, 262, 500, 500) xRadius:130 yRadius:130] fill];
                NSAttributedString *mark = [[NSAttributedString alloc] initWithString:@"M" attributes:@{
                    NSForegroundColorAttributeName: navy,
                    NSFontAttributeName: [NSFont systemFontOfSize:300 weight:NSFontWeightHeavy],
                }];
                NSSize bounds = mark.size;
                [mark drawAtPoint:NSMakePoint((1024 - bounds.width) / 2, (1024 - bounds.height) / 2 + 10)];
                [NSGraphicsContext restoreGraphicsState];

                NSString *filename = [NSString stringWithFormat:@"icon_%ldx%ld%@.png", (long)size, (long)size,
                    scale == 2 ? @"@2x" : @""];
                NSData *png = [bitmap representationUsingType:NSBitmapImageFileTypePNG properties:@{}];
                if (![png writeToFile:[directory stringByAppendingPathComponent:filename] atomically:YES]) {
                    return EXIT_FAILURE;
                }
            }
        }
        return EXIT_SUCCESS;
    }
}
