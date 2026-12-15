import { useState } from "react";
import { toast } from "sonner";
import { BellRing, Share, X } from "lucide-react";
import { enablePush, isAppleMobile, usePushState } from "@/lib/onesignal";
import { useDevicePlayer } from "@/lib/golf";

const DISMISS_KEY = "cg-push-banner-dismissed";

/** "Enable Phone Notifications" call-to-action for the signed-in player (hidden once on, or if dismissed). */
export function PushBanner() {
  const me = useDevicePlayer();
  const state = usePushState();
  const [hidden, setHidden] = useState(() => localStorage.getItem(DISMISS_KEY) === "1");
  const [busy, setBusy] = useState(false);
  if (!me || hidden || state === "loading" || state === "unavailable" || state === "granted") return null;

  const dismiss = () => { localStorage.setItem(DISMISS_KEY, "1"); setHidden(true); };
  const enable = async () => {
    setBusy(true);
    try {
      if (await enablePush()) toast.success("Phone notifications are on", { description: "You'll get challenges, #1 alerts and new drills on your lock screen." });
      else toast.error("Notifications weren't allowed", { description: "You can turn them on later in your phone's Settings → Notifications." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="push-banner" className="animate-rise-in relative mb-5 overflow-hidden rounded-2xl border-2 border-carolina bg-white p-4 shadow-[0_10px_30px_-18px_rgba(19,41,75,0.6)]">
      <button type="button" data-testid="push-banner-dismiss" onClick={dismiss} aria-label="Hide notifications banner"
        className="absolute top-2 right-2 rounded-full p-1 text-slate-ink transition-colors duration-150 hover:bg-ice hover:text-navy">
        <X className="size-4" />
      </button>
      <div className="flex items-start gap-3 pr-6">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-navy text-carolina">
          <BellRing className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-extrabold text-navy" data-testid="push-banner-title">Get alerts on your lock screen</p>
          <p className="text-sm text-slate-ink">Challenges, when someone takes your #1 spot, and new drills from Coach.</p>

          {state === "needs-home-screen" ? (
            <ol className="mt-3 space-y-1.5 rounded-xl bg-ice p-3 text-sm text-navy" data-testid="push-banner-ios-steps">
              <li className="flex items-center gap-1.5"><b>1.</b> Tap <Share className="inline size-4 text-carolina" /> <b>Share</b> → <b>Add to Home Screen</b></li>
              <li><b>2.</b> Open Carolina Golf from your <b>Home Screen</b> icon</li>
              <li><b>3.</b> Tap <b>Enable Phone Notifications</b> there</li>
            </ol>
          ) : state === "denied" ? (
            <p className="mt-3 rounded-xl bg-ice p-3 text-sm text-navy" data-testid="push-banner-denied">
              Notifications are blocked for this app. Turn them on in your phone's <b>Settings → Notifications → Carolina Golf</b>
              {isAppleMobile() ? "" : " (or the site settings in your browser)"}.
            </p>
          ) : (
            <>
              {isAppleMobile() && (
                <p className="mt-2 text-xs text-slate-ink">iPhone: First tap Share → Add to Home Screen, then open from your Home Screen and tap Enable.</p>
              )}
              <button type="button" data-testid="push-banner-enable" onClick={enable} disabled={busy}
                className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-carolina text-sm font-extrabold text-white shadow-[0_6px_16px_-8px_rgba(75,156,211,0.9)] transition-[transform,background-color] duration-100 hover:bg-[#3d8bc0] active:scale-[0.98] disabled:opacity-60 sm:w-auto sm:px-6">
                <BellRing className="size-4" /> {busy ? "Waiting for your phone…" : "Enable Phone Notifications"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
