// Carolina Golf's single root service worker.
// 1) OneSignal Web Push (v16): receives and shows lock-screen notifications.
importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");
// 2) The app's own install/offline shell logic (kept in /sw.js so it stays readable).
importScripts("/sw.js");
