// Opens one page in the engine of Safari, which every Mac has inside, without a window and without a symbol in the Dock. The app starts it with
// "osascript -l JavaScript drawer-webkit.js <address>" when a 3D film has to be drawn and no page of the app is open, see src/drawer.js, and
// ends it afterwards. Nothing is installed for this, and nothing of Safari itself is used: no tabs, no history, no passwords.
/* global ObjC, $ */
ObjC.import('Cocoa');
ObjC.import('WebKit');
const kept = {}; // what is needed until the end. Otherwise it would be tidied away while the page still draws
function parent() {
  try {
    ObjC.bindFunction('getppid', ['int', []]);
    return $.getppid();
  } catch { return null; }
}

// eslint-disable-next-line no-unused-vars
function run([address]) {
  const app = $.NSApplication.sharedApplication;
  app.setActivationPolicy(2); // never in the Dock, and it can't come to the front
  // The Mac slows down programs that nobody sees. This one is at work.
  kept.busy = $.NSProcessInfo.processInfo.beginActivityWithOptionsReason(0xff00ffffff, $('Drawing a video'));
  const set = $.WKWebViewConfiguration.alloc.init;
  set.setWebsiteDataStore($.WKWebsiteDataStore.nonPersistentDataStore); // nothing of it stays on the disk
  // Since macOS 14 a page that nobody sees falls asleep, unless it is told not to.
  if (set.preferences.respondsToSelector('setInactiveSchedulingPolicy:')) set.preferences.setInactiveSchedulingPolicy(2);
  const frame = $.NSMakeRect(0, 0, 420, 320);
  kept.page = $.WKWebView.alloc.initWithFrameConfiguration(frame, set);
  // The page belongs to a window that is never shown.
  kept.holder = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(frame, 0, 2, false);
  kept.holder.setContentView(kept.page);
  kept.page.loadRequest($.NSURLRequest.requestWithURL($.NSURL.URLWithString($(address))));
  app.finishLaunching;
  // The app ends this when it isn't needed any more. When the app itself is gone, this ends too.
  const ours = parent();
  while (parent() === ours) $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(3));
}
