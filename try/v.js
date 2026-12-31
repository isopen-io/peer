ObjC.import('Cocoa'); ObjC.import('stdlib');
function run(argv) {
  const how = argv[0]; const log = (t) => $.NSFileHandle.fileHandleWithStandardError.writeData($(`${how}: ${t}\n`).dataUsingEncoding($.NSUTF8StringEncoding));
  const app = $.NSApplication.sharedApplication; app.setActivationPolicy($.NSApplicationActivationPolicyAccessory); const input = $.NSFileHandle.fileHandleWithStandardInput; let n = 0; let mark = false;
  const text = (d) => $.NSString.alloc.initWithDataEncoding(d, $.NSUTF8StringEncoding).js;
  if (how === 'poll') { ObjC.bindFunction('poll', ['int', ['void *', 'unsigned int', 'int']]); ObjC.bindFunction('getppid', ['int', []]); }
  const fds = $.NSMutableData.dataWithLength(8);
  const ready = () => { const b = $.NSMutableData.dataWithBase64EncodedStringOptions ? null : null; fds.setData($.NSData.alloc.initWithBase64EncodedStringOptions($('AAAAAAEAAAA='), 0)); return $.poll(fds.mutableBytes, 1, 0); };
  ObjC.registerSubclass({ name: `Hands${how}`, methods: {
    'heard:': { types: ['void', ['id']], implementation: (note) => { try { const d = how === 'read' ? note.userInfo.objectForKey('NSFileHandleNotificationDataItem') : input.availableData; log(`heard ${d.length} ${String(text(d)).slice(0, 20)}`); if (Number(d.length) === 0) { log('eof'); $.exit(0); } if (how === 'read') input.readInBackgroundAndNotify; else input.waitForDataInBackgroundAndNotify; } catch (e) { log(`wrong ${e}`); } } },
    'tick:': { types: ['void', ['id']], implementation: () => { try { n += 1; if (n < 3) log(`tick ${n}`); if (how === 'poll') { let r = ready(); while (r > 0) { const d = input.availableData; log(`polled ${d.length}`); if (Number(d.length) === 0) $.exit(0); r = ready(); } } } catch (e) { if (!mark) { mark = true; log(`wrong ${e}`); } } } } } });
  const hands = $[`Hands${how}`].alloc.init; log(`names ${ObjC.unwrap($.NSFileHandleDataAvailableNotification)} ${ObjC.unwrap($.NSFileHandleReadCompletionNotification)}`);
  $.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(0.2, hands, 'tick:', $(), true);
  const name = how === 'read' ? 'NSFileHandleReadCompletionNotification' : 'NSFileHandleDataAvailableNotification';
  if (how !== 'poll') { $.NSNotificationCenter.defaultCenter.addObserverSelectorNameObject(hands, 'heard:', $(name), how === 'any' ? $() : input); if (how === 'read') input.readInBackgroundAndNotify; else if (how === 'call') input.waitForDataInBackgroundAndNotify(); else input.waitForDataInBackgroundAndNotify; }
  log('runs'); app.run;
}
