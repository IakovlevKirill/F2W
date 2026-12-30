// Look up just the origin. Search terms and signed media paths never enter argv.
#import <Foundation/Foundation.h>
#import <CFNetwork/CFNetwork.h>

static void resolved(void *info, CFArrayRef list, CFErrorRef error) {
    if (list) *((CFArrayRef *)info) = CFRetain(list);
    CFRunLoopStop(CFRunLoopGetCurrent());
}

int main(int argc, char **argv) {
    @autoreleasepool {
        if (argc != 2) return 1;
        NSURL *url = [NSURL URLWithString:@(argv[1])];
        if (![url.scheme isEqual:@"https"] || !url.host) return 1;
        NSDictionary *settings = CFBridgingRelease(CFNetworkCopySystemProxySettings());
        if (!settings) return 1;
        NSArray *proxies = CFBridgingRelease(CFNetworkCopyProxiesForURL((__bridge CFURLRef)url, (__bridge CFDictionaryRef)settings));
        NSDictionary *record = proxies.firstObject;
        NSURL *pac = record[(__bridge NSString *)kCFProxyAutoConfigurationURLKey];
        if (pac) {
            CFArrayRef answer = NULL;
            CFStreamClientContext context = {0, &answer, NULL, NULL, NULL};
            CFRunLoopSourceRef source = CFNetworkExecuteProxyAutoConfigurationURL((__bridge CFURLRef)pac, (__bridge CFURLRef)url, resolved, &context);
            if (!source) return 1;
            CFRunLoopAddSource(CFRunLoopGetCurrent(), source, kCFRunLoopDefaultMode);
            CFRunLoopRunInMode(kCFRunLoopDefaultMode, 2.0, false);
            CFRunLoopSourceInvalidate(source);
            CFRelease(source);
            if (!answer) return 1;
            NSArray *result = CFBridgingRelease(answer);
            record = result.firstObject;
        }
        NSString *type = record[(__bridge NSString *)kCFProxyTypeKey];
        if ([type isEqual:(__bridge NSString *)kCFProxyTypeNone]) return 0;
        BOOL socks = [type isEqual:(__bridge NSString *)kCFProxyTypeSOCKS];
        if (!socks && ![type isEqual:(__bridge NSString *)kCFProxyTypeHTTP] &&
            ![type isEqual:(__bridge NSString *)kCFProxyTypeHTTPS]) return 1;
        NSURLComponents *proxy = [NSURLComponents new];
        // The macOS Secure Web Proxy setting names the CONNECT proxy for HTTPS destinations.
        proxy.scheme = socks ? @"socks5" : @"http";
        proxy.host = record[(__bridge NSString *)kCFProxyHostNameKey];
        proxy.port = record[(__bridge NSString *)kCFProxyPortNumberKey];
        if (!proxy.host.length || !proxy.port || !proxy.string) return 1;
        puts(proxy.string.UTF8String);
        return 0;
    }
}
