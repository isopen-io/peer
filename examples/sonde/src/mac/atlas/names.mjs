// HOW A DEVICE IS CALLED: the registry's own word, except where a person has a better one.

const NAMES = [[/^AppleSmartBattery$/, 'Battery'], [/^AGXAccelerator/, 'Graphics processor'], [/^IOMobileFramebuffer/, 'Screen output'], [/^IOEmbeddedNVMeBlockDevice$/, 'Built-in disk'], [/^AppleSDXC/, 'Card reader'], [/^IODiskImageBlock/, 'Mounted disk image']];
export const deviceName = (e) => NAMES.find(([form]) => form.test(e.kind))?.[1] ?? e.name.replace(/@[\da-f,]+$/i, '');
