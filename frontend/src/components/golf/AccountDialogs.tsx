import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Camera, KeyRound, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { apiPost, apiUpload } from "@/lib/api";
import {
  compressImage, errMsg, openPinSetup, openProfile, setDevicePlayer, useDevicePlayer, usePinSetup, useProfileOpen,
} from "@/lib/golf";
import type { Player, PinSetup } from "@/lib/types";
import { Avatar, TeamBadge } from "./Badges";
import { PinInput, usePlayers } from "./PlayerPicker";

/** New PIN + confirm. Used for the forced first-login step and for changing a PIN later. */
function NewPinForm({ playerId, currentPin, submitLabel, onSaved }: {
  playerId: string; currentPin: string; submitLabel: string; onSaved: (p: Player, newPin: string) => void;
}) {
  const qc = useQueryClient();
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const save = useMutation({
    mutationFn: () => apiPost<Player>("/auth/set-pin", { player_id: playerId, pin: currentPin, new_pin: next } satisfies PinSetup),
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ["players"] });
      qc.invalidateQueries({ queryKey: ["me-check"] });
      onSaved(p, next);
      setNext("");
      setConfirm("");
    },
    onError: (e) => toast.error(errMsg(e, "Could not save PIN")),
  });
  const mismatch = confirm.length === 4 && confirm !== next;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="font-bold text-navy">New PIN</Label>
          <PinInput value={next} onChange={setNext} testId="private-pin-new-input" />
        </div>
        <div className="space-y-1.5">
          <Label className="font-bold text-navy">Confirm</Label>
          <PinInput value={confirm} onChange={setConfirm} testId="private-pin-confirm-input" />
        </div>
      </div>
      {mismatch && <p className="text-sm font-semibold text-lose" data-testid="private-pin-mismatch">PINs don't match.</p>}
      <Button data-testid="private-pin-save-button" disabled={next.length !== 4 || confirm !== next || save.isPending} onClick={() => save.mutate()}
        className="h-12 w-full rounded-xl bg-navy font-extrabold text-white transition-transform duration-100 hover:bg-[#1c3a69] active:scale-[0.98]">
        {submitLabel}
      </Button>
    </div>
  );
}

/** Forced the first time a player signs in with a starting (or coach-reset) PIN. */
export function PinSetupDialog() {
  const t = usePinSetup();
  const me = useDevicePlayer();
  const cancel = () => {
    if (t && me?.id === t.id && me.pin === t.pin) setDevicePlayer(null); // starting PIN can't stay remembered
    openPinSetup(null);
  };
  return (
    <Dialog open={!!t} onOpenChange={(o) => !o && cancel()}>
      <DialogContent className="rounded-2xl sm:max-w-md" data-testid="pin-setup-modal">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-navy"><LockKeyhole className="size-5 text-carolina" /> Choose Your Private PIN</DialogTitle>
          <DialogDescription>
            {t ? `${t.name.split(" ")[0]}, pick a 4-digit PIN only you know so nobody else can log scores as you.` : ""}
          </DialogDescription>
        </DialogHeader>
        {t && (
          <NewPinForm playerId={t.id} currentPin={t.pin} submitLabel="Save My Private PIN" onSaved={(p, newPin) => {
            if (t.remember || me?.id === t.id) setDevicePlayer({ id: p.id, name: p.name, team: p.team, pin: newPin });
            toast.success("Private PIN saved — you're all set");
            openPinSetup(null);
          }} />
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Signed-in player's profile: headshot + change PIN. */
export function ProfileDialog() {
  const open = useProfileOpen();
  const me = useDevicePlayer();
  const qc = useQueryClient();
  const { data: players = [] } = usePlayers();
  const self = players.find((p) => p.id === me?.id);
  const fileRef = useRef<HTMLInputElement>(null);
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", await compressImage(file), "headshot.jpg");
      form.append("pin", me!.pin);
      return apiUpload<Player>(`/players/${me!.id}/photo`, form);
    },
    onSuccess: () => {
      ["players", "leaderboard", "feed", "recap", "stats", "coach-players"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      toast.success("Headshot updated");
    },
    onError: (e) => toast.error(errMsg(e, "Could not upload photo")),
  });

  return (
    <Dialog open={open && !!me} onOpenChange={(o) => openProfile(o)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-md" data-testid="profile-modal">
        <DialogHeader>
          <DialogTitle className="text-navy">My Profile</DialogTitle>
          <DialogDescription>Your headshot shows on leaderboards, the team feed and your Season Recap.</DialogDescription>
        </DialogHeader>
        {me && (
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <Avatar name={me.name} photo={self?.photo_url} className="size-20 text-2xl ring-4 ring-carolina/40" />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="truncate text-lg font-extrabold text-navy" data-testid="profile-name">{me.name}</p>
                <TeamBadge team={me.team} />
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic" className="hidden" data-testid="profile-photo-input"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = ""; }} />
                <Button variant="outline" data-testid="profile-photo-upload-button" disabled={upload.isPending} onClick={() => fileRef.current?.click()}
                  className="h-11 w-full rounded-xl bg-white font-bold text-navy">
                  <Camera className="size-4 text-carolina" /> {upload.isPending ? "Uploading…" : self?.photo_url ? "Change Headshot" : "Add Headshot"}
                </Button>
              </div>
            </div>
            <div className="space-y-3 rounded-2xl border bg-ice p-4" data-testid="profile-change-pin">
              <p className="flex items-center gap-2 font-extrabold text-navy"><KeyRound className="size-4 text-carolina" /> Change My PIN</p>
              <NewPinForm playerId={me.id} currentPin={me.pin} submitLabel="Update PIN" onSaved={(p, newPin) => {
                setDevicePlayer({ id: p.id, name: p.name, team: p.team, pin: newPin });
                toast.success("PIN updated");
              }} />
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
