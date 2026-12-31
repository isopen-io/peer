// THE ICON OF SONDE ON A MAC: in the menu bar, with a small widget. src/app.mjs starts it with osascript, says what to show
// (one JSON object a line) and hears one word at a time: open, explore, quit. It asks nothing of the machine itself.
ObjC.import('Cocoa'); ObjC.import('stdlib');

function run() {
  const say = (word) => $.NSFileHandle.fileHandleWithStandardOutput.writeData($(`${word}\n`).dataUsingEncoding($.NSUTF8StringEncoding));
  // (A 64-bit number of the Mac may reach this script as text: Number() before comparing it.)
  // What goes wrong is said to who started it, and what comes next is still heard.
  const wrong = (e) => $.NSFileHandle.fileHandleWithStandardError.writeData($(`${e}\n`).dataUsingEncoding($.NSUTF8StringEncoding));
  const app = $.NSApplication.sharedApplication; app.setActivationPolicy($.NSApplicationActivationPolicyAccessory);
  const item = $.NSStatusBar.systemStatusBar.statusItemWithLength($.NSVariableStatusItemLength); item.button.title = $('◔ Sonde'); item.button.toolTip = $('Sonde');
  const menu = $.NSMenu.alloc.init; item.menu = menu; const input = $.NSFileHandle.fileHandleWithStandardInput; let kept = '';

  // --- the widget: a small panel above the other windows, on every desktop ---
  const WIDE = 240; const panel = $.NSPanel.alloc.initWithContentRectStyleMaskBackingDefer($.NSMakeRect(0, 0, WIDE, 80), $.NSWindowStyleMaskTitled | $.NSWindowStyleMaskClosable | $.NSWindowStyleMaskUtilityWindow | $.NSWindowStyleMaskNonactivatingPanel, $.NSBackingStoreBuffered, false);
  panel.title = $('Sonde'); panel.level = $.NSFloatingWindowLevel; panel.hidesOnDeactivate = false; panel.releasedWhenClosed = false; panel.movableByWindowBackground = true; panel.collectionBehavior = $.NSWindowCollectionBehaviorCanJoinAllSpaces; panel.setFrameAutosaveName($('SondeWidget'));
  const TONES = { good: $.NSColor.systemGreenColor, warn: $.NSColor.systemOrangeColor, bad: $.NSColor.systemRedColor };
  const words = (text, x, y, wide, right) => { const t = $.NSTextField.labelWithString($(text)); t.frame = $.NSMakeRect(x, y, wide, 17); if (right) { t.sizeToFit; t.setFrameOrigin($.NSMakePoint(x + wide - t.frame.size.width, y)); } return t; };
  const drawWidget = (s) => {
    const high = 14 + s.gauges.reduce((n, g) => n + (g.part === null ? 24 : 36), 0); const view = $.NSView.alloc.initWithFrame($.NSMakeRect(0, 0, WIDE, high)); let y = high - 24;
    for (const g of s.gauges) {
      view.addSubview(words(g.name, 12, y, 140, false)); view.addSubview(words(g.text, 140, y, WIDE - 152, true)); y -= 12;
      if (g.part !== null) { const bar = $.NSLevelIndicator.alloc.initWithFrame($.NSMakeRect(12, y, WIDE - 24, 8)); bar.levelIndicatorStyle = $.NSLevelIndicatorStyleContinuousCapacity; bar.minValue = 0; bar.maxValue = 1; bar.doubleValue = g.part; if (TONES[g.tone]) bar.fillColor = TONES[g.tone]; view.addSubview(bar); y -= 12; } y -= 12;
    }
    const top = panel.frame.origin.y + panel.frame.size.height; panel.setContentSize($.NSMakeSize(WIDE, high)); panel.setFrameTopLeftPoint($.NSMakePoint(panel.frame.origin.x, top)); panel.contentView = view;
  };

  // --- the menu ---
  let shown = ''; const line = (text, does, key = '') => { const i = $.NSMenuItem.alloc.initWithTitleActionKeyEquivalent($(text.length > 80 ? `${text.slice(0, 79)}…` : text), does ?? null, $(key)); if (does) i.target = hands; else i.enabled = false; menu.addItem(i); };
  const fill = (s) => {
    const now = JSON.stringify([s.gauges.map((g) => g.text), s.looks, s.more]); if (now === shown) return; shown = now; menu.removeAllItems;
    line('Open Sonde', 'open:', 'o'); line('Explore', 'explore:', 'e'); line('Widget', 'widget:', 'w');
    for (const part of [s.gauges.map((g) => `${g.name}: ${g.text}`), [...s.looks, ...(s.more > 0 ? [`and ${s.more} more`] : [])]]) if (part.length > 0) { menu.addItem($.NSMenuItem.separatorItem); part.forEach((t) => line(t)); }
    menu.addItem($.NSMenuItem.separatorItem); line('Quit', 'quit:', 'q');
  };
  const heard = (text) => {
    kept += text; const all = kept.split('\n'); kept = all.pop();
    const last = all.filter(Boolean).at(-1); if (!last) return; let s; try { s = JSON.parse(last); } catch (e) { return; }
    const first = s.gauges[0]; item.button.title = $(`${s.waits ? '!' : '◔'}${first ? ` ${first.text}` : ''}`); item.button.toolTip = $(s.name); fill(s); drawWidget(s); if (s.widget) panel.orderFrontRegardless;
  };
  ObjC.registerSubclass({
    name: 'SondeHands', methods: {
      'open:': { types: ['void', ['id']], implementation: () => say('open') }, 'explore:': { types: ['void', ['id']], implementation: () => say('explore') }, 'quit:': { types: ['void', ['id']], implementation: () => say('quit') },
      'widget:': { types: ['void', ['id']], implementation: () => { if (panel.isVisible) panel.orderOut(null); else panel.orderFrontRegardless; } },
      'heard:': { types: ['void', ['id']], implementation: () => { const data = input.availableData; if (Number(data.length) === 0) $.exit(0); input.waitForDataInBackgroundAndNotify; try { heard($.NSString.alloc.initWithDataEncoding(data, $.NSUTF8StringEncoding).js ?? ''); } catch (e) { wrong(e); } } },
    },
  });
  const hands = $.SondeHands.alloc.init; fill({ gauges: [], looks: [], more: 0 }); panel.center;
  $.NSNotificationCenter.defaultCenter.addObserverSelectorNameObject(hands, 'heard:', $.NSFileHandleDataAvailableNotification, input); input.waitForDataInBackgroundAndNotify;
  app.run;
}
