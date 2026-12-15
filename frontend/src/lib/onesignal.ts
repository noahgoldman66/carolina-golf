import { useEffect } from "react";
import OneSignal from "react-onesignal";
import { createStore } from "./golf";

/** Public OneSignal App ID (safe in the browser). The REST API key lives only in Supabase secrets. */
export const ONESIGNAL_APP_ID = "9b0d6f39-fdef-4641-87c8-7376b2ad287d";

export type PushState = "loading" | "unavailable" | "needs-home-screen" | "default" | "granted" | "denied";
const stateStore = createStore<PushState>(() => "loading");
export const usePushState = () => stateStore.use();

export const isAppleMobile = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isStandalone = () =>
  (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia("(display-mode: standalone)").matches;

const nativePermission = (): PushState => {
  const p = typeof Notification !== "undefined" ? Notification.permission : "default";
  return p === "granted" ? "granted" : p === "denied" ? "denied" : "default";
};

let ready: Promise<boolean> | null = null;
/** Init the OneSignal SDK once. Resolves false where push can't work (wrong site URL, unsupported browser, iOS tab). */
export function initPush(): Promise<boolean> {
  if (ready) return ready;
  // iOS only allows web push from the Home Screen app (iOS 16.4+), never from a Safari tab.
  if (isAppleMobile() && !isStandalone()) {
    stateStore.set("needs-home-screen");
    return (ready = Promise.resolve(false));
  }
  ready = OneSignal.init({
    appId: ONESIGNAL_APP_ID,
    serviceWorkerPath: "OneSignalSDKWorker.js", // also carries the app's offline shell (imports /sw.js)
    serviceWorkerParam: { scope: "/" },
    allowLocalhostAsSecureOrigin: true,
  })
    .then(() => {
      if (!OneSignal.Notifications.isPushSupported()) { stateStore.set("unavailable"); return false; }
      stateStore.set(nativePermission());
      OneSignal.Notifications.addEventListener("permissionChange", () => stateStore.set(nativePermission()));
      return true;
    })
    .catch((e: unknown) => {
      // e.g. "Can only be used on: https://your-site" when opened on a URL that isn't the OneSignal Site URL
      console.info("Phone notifications unavailable here:", e instanceof Error ? e.message : e);
      stateStore.set("unavailable");
      return false;
    });
  return ready;
}

/** Must run from a tap (iOS requires a user gesture). Returns true when notifications are on. */
export async function enablePush(): Promise<boolean> {
  if (!(await initPush())) return false;
  const ok = await OneSignal.Notifications.requestPermission();
  stateStore.set(nativePermission());
  return ok || nativePermission() === "granted";
}

/** Keep the OneSignal External ID equal to the signed-in / remembered player's Supabase players.id. */
export function usePushIdentity(playerId: string | undefined) {
  useEffect(() => {
    let cancelled = false;
    void initPush().then(async (ok) => {
      if (!ok || cancelled) return;
      try {
        if (playerId) await OneSignal.login(playerId);
        else await OneSignal.logout();
      } catch (e) {
        console.info("OneSignal identity:", e);
      }
    });
    return () => { cancelled = true; };
  }, [playerId]);
}
