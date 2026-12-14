import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Award, Check, Swords } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { errMsg, formatScore } from "@/lib/golf";
import type { AttemptView, ChallengeCreate, ChallengeOut } from "@/lib/types";
import { Avatar } from "./Badges";
import { usePlayers } from "./PlayerPicker";

/** Shown after a score is logged: pick teammates (same team) to challenge to beat it. */
export function ChallengePanel({ attempt, pin, onDone }: { attempt: AttemptView; pin: string; onDone: () => void }) {
  const { data: players = [] } = usePlayers();
  // Alumni can challenge anyone; everyone else challenges their own team.
  const mates = players.filter((p) => p.id !== attempt.player_id && (attempt.team === "Alumni" || p.team === attempt.team));
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setPicked((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const send = useMutation({
    mutationFn: () => apiPost<ChallengeOut>("/challenges", {
      player_id: attempt.player_id, pin, attempt_id: attempt.id, target_ids: [...picked],
    } satisfies ChallengeCreate),
    onSuccess: (r) => {
      toast.success(r.sent ? `Challenge sent to ${r.sent} teammate${r.sent === 1 ? "" : "s"}` : "Already challenged with this score");
      onDone();
    },
    onError: (e) => toast.error(errMsg(e, "Could not send challenge")),
  });
  const score = formatScore(attempt.score, attempt);

  return (
    <div className="animate-rise-in space-y-4 p-5" data-testid="challenge-panel">
      <div className="argyle-bg rounded-2xl p-4 text-white">
        <p className="text-[11px] font-bold tracking-widest text-carolina uppercase">Score logged</p>
        <p className="tnum text-3xl font-extrabold" data-testid="challenge-logged-score">{score}</p>
        <p className="text-sm text-white/80">{attempt.drill_name}{attempt.beat ? " · Goal beaten!" : ""}</p>
        {attempt.new_badges.length > 0 && (
          <div className="animate-pop-in mt-3 rounded-xl border-2 border-[#F2B705] bg-[#F2B705]/15 p-2.5" data-testid="badge-unlocked-banner">
            <p className="flex items-center gap-1.5 text-xs font-extrabold tracking-widest text-[#F2B705] uppercase"><Award className="size-4" /> Badge Unlocked!</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {attempt.new_badges.map((b) => (
                <span key={b} className="rounded-full bg-[#F2B705] px-2 py-0.5 text-[11px] font-extrabold text-navy" data-testid="badge-unlocked-item">{b}</span>
              ))}
            </div>
          </div>
        )}
      </div>
      <div>
        <p className="flex items-center gap-2 font-extrabold text-navy"><Swords className="size-5 text-carolina" /> Challenge a teammate</p>
        <p className="text-sm text-slate-ink">
          {attempt.team === "Alumni" ? "Alumni can challenge anyone on the roster. " : ""}They get an alert to beat {score}. You'll hear about it if they do.
        </p>
      </div>
      <div className="grid max-h-64 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2" data-testid="challenge-teammate-list">
        {mates.map((p) => {
          const on = picked.has(p.id);
          return (
            <button key={p.id} type="button" data-testid={`challenge-pick-${p.id}`} onClick={() => toggle(p.id)}
              className={cn("flex items-center gap-2 rounded-xl border p-2 text-left transition-[background-color,border-color,transform] duration-150 active:scale-[0.98]",
                on ? "border-carolina bg-[#EBF4FA]" : "bg-white hover:bg-ice")}>
              <Avatar name={p.name} photo={p.photo_url} className="size-8 text-xs" />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-navy">{p.name}</span>
              <span className={cn("flex size-5 items-center justify-center rounded-full border-2", on ? "border-carolina bg-carolina text-white" : "border-hair")}>
                {on && <Check className="size-3" strokeWidth={3} />}
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex gap-2">
        <Button variant="outline" data-testid="challenge-skip-button" onClick={onDone} className="h-12 rounded-xl">Done</Button>
        <Button data-testid="challenge-send-button" disabled={!picked.size || send.isPending} onClick={() => send.mutate()}
          className="h-12 flex-1 rounded-xl bg-navy font-extrabold text-white transition-transform duration-100 hover:bg-[#1c3a69] active:scale-[0.98]">
          <Swords className="size-4 text-[#F2B705]" /> Send Challenge{picked.size ? ` (${picked.size})` : ""}
        </Button>
      </div>
    </div>
  );
}
