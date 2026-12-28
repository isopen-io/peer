// THE POWER SETTINGS OF WINDOWS, by the numbers that every Windows gives them.

const SETTINGS = { screen: '3c0bc021-c8a8-4e07-a973-6b14cbcb2b7e', sleep: '29f6c1db-86da-48c5-9fdb-f2b67b1f44da', hibernate: '9d7815a6-7ee4-497e-8888-515a05f02364' };
export const settingOf = (name) => SETTINGS[name];
// The word of "powercfg /change" for each, before "-ac" or "-dc".
export const TIMEOUT = { screen: 'monitor-timeout', sleep: 'standby-timeout', hibernate: 'hibernate-timeout' };

const PLANS = { 'a1841308-3541-4fab-bc81-f71556f20b4a': 'power-saver', '381b4222-f694-41f0-9685-ff5bb260df2e': 'balanced', '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c': 'high-performance', 'e9a42b02-d5df-448d-aa00-03f14749eb61': 'ultimate-performance' };
// A plan someone made only has its number: its name is in the language and with the letters of whoever wrote it.
export const planName = ({ id }) => PLANS[id] ?? id;
export const planId = (name) => Object.entries(PLANS).find(([, n]) => n === name)?.[0] ?? name;
