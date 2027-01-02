import { useRef, useState } from "react";
import { addDays, format, parseISO, startOfWeek } from "date-fns";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Archive, ArchiveRestore, BellRing, CalendarPlus, Camera, CalendarRange, CheckCircle2, ChevronLeft, ChevronRight, Download, History, KeyRound, RotateCcw, Lock, LogOut, Pencil, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { apiDelete, apiGet, apiPatch, apiPost, apiPut, apiText, apiUpload } from "@/lib/api";
import { cn } from "@/lib/utils";
import { compressImage, errMsg, formatScore, teamShort, teamSlug, getCoachPin, goalText, prettyDate, setCoachPin, timeAgo } from "@/lib/golf";
import {
  CATEGORIES, GOAL_TYPES, SCORING_TYPES, TEAMS,
  type Category, type CreatedOut, type Direction, type Drill, type DrillBase, type DeletedAttemptView, type DrillUpdate, type GoalType, type LeaderRow, type OkOut,
  type NudgeIn, type NudgeOut, type Player, type PlayerCoach, type PlayerCreate, type PlayerUpdate, type PulseOut, type Season, type SeasonBase, type ScoringType, type Team, type TodayOut,
} from "@/lib/types";
import { PageHeading } from "@/components/golf/AppShell";
import { Avatar, DirectionBadge, TeamBadge } from "@/components/golf/Badges";
import { PinInput } from "@/components/golf/PlayerPicker";
import { seasonRange, useSeasons } from "@/components/golf/SeasonPicker";
import { INITIAL_POWER_ROUNDS, POWER_ROUNDS_KEY, parsePowerRankingsCsv, usePowerRounds, useSavePowerRounds, type PowerRound, type RoundType } from "@/lib/powerRankings";
import { DEFAULT_MENS_ROSTER, useQualifyingState, useSaveQualifyingState, type QualifyingRound } from "@/lib/qualifying";
import { ToughBoardAdminSync } from "@/components/golf/ToughBoardAdminSync";
import {
  computeDrill345Standings,
  useDrill345State,
  useSaveDrill345State,
  type Drill345PlayerRecord,
} from "@/lib/drill345";
import { supabase } from "@/lib/supabase";
import {
  calculateMomentumStats,
  calculateScoringAveragesFromPowerRounds,
  rankToughBoardPlayers,
} from "@/lib/toughBoard";

export default function Coach() {
  const [pin, setPin] = useState(getCoachPin());
  if (!pin) return <CoachLock onUnlock={(p) => { setCoachPin(p); setPin(p); }} />;
  return (
    <div>
      <PageHeading title="Coach Admin" sub="Drills, roster & data export">
        <Button
          variant="outline"
          data-testid="coach-lock-button"
          className="h-11 rounded-xl bg-white font-bold text-navy dark:border-[#2B5282] dark:bg-[#13294B] dark:text-[#F4F7FA]"
          onClick={() => { setCoachPin(null); setPin(""); }}
        >
          <LogOut className="size-4" /> Lock
        </Button>
      </PageHeading>
           <Tabs defaultValue="drills">
        <TabsList className="mb-4 grid w-full grid-cols-5 items-center gap-1 rounded-xl bg-ice-2 p-1 group-data-horizontal/tabs:h-11">
          <TabsTrigger
            value="drills"
            data-testid="coach-tab-drills"
            className="h-9 rounded-lg px-1 text-xs font-bold text-navy data-active:bg-carolina data-active:text-white dark:data-active:bg-carolina dark:data-active:text-white sm:text-sm"
          >
            Drills
          </TabsTrigger>
          <TabsTrigger
            value="roster"
            data-testid="coach-tab-roster"
            className="h-9 rounded-lg px-1 text-xs font-bold text-navy data-active:bg-carolina data-active:text-white dark:data-active:bg-carolina dark:data-active:text-white sm:text-sm"
          >
            Roster
          </TabsTrigger>
          <TabsTrigger
            value="plans"
            data-testid="coach-tab-plans"
            className="h-9 rounded-lg px-1 text-xs font-bold text-navy data-active:bg-carolina data-active:text-white dark:data-active:bg-carolina dark:data-active:text-white sm:text-sm"
          >
            Plans
          </TabsTrigger>
          <TabsTrigger
            value="pulse"
            data-testid="coach-tab-pulse"
            className="h-9 rounded-lg px-1 text-xs font-bold text-navy data-active:bg-carolina data-active:text-white dark:data-active:bg-carolina dark:data-active:text-white sm:text-sm"
          >
            Pulse
          </TabsTrigger>
          <TabsTrigger
            value="export"
            data-testid="coach-tab-export"
            className="h-9 rounded-lg px-1 text-xs font-bold text-navy data-active:bg-carolina data-active:text-white dark:data-active:bg-carolina dark:data-active:text-white sm:text-sm"
          >
            More
          </TabsTrigger>
        </TabsList>
        <TabsContent value="drills"><DrillAdmin pin={pin} /></TabsContent>
        <TabsContent value="roster"><RosterAdmin pin={pin} /></TabsContent>
        <TabsContent value="plans"><PlanAssign pin={pin} /></TabsContent>
        <TabsContent value="pulse"><PracticePulse pin={pin} /></TabsContent>
        <TabsContent value="export" className="space-y-4">
        <TabsContent value="export" className="space-y-4">
          <Drill345Admin pin={pin} />
          <ToughBoardAdminSync pin={pin} season="2026-27" />
          <QualifyingAdmin pin={pin} />
          <PowerRankingsAdmin pin={pin} />
          <SeasonsPanel pin={pin} />
          <ExportPanel pin={pin} />
          <ScoreHistoryPanel pin={pin} />
          <CoachPinPanel pin={pin} onChanged={(p) => { setCoachPin(p); setPin(p); }} />
        </TabsContent>

          <ToughBoardAdminSync pin={pin} season="2026-27" />
          <QualifyingAdmin pin={pin} />
          <PowerRankingsAdmin pin={pin} />
          <SeasonsPanel pin={pin} />
          <ExportPanel pin={pin} />
          <ScoreHistoryPanel pin={pin} />
          <CoachPinPanel pin={pin} onChanged={(p) => { setCoachPin(p); setPin(p); }} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function CoachLock({ onUnlock }: { onUnlock: (p: string) => void }) {
  const [pin, setPin] = useState("");
  const check = useMutation({
    mutationFn: (p: string) => apiPost<OkOut>("/auth/coach", { pin: p }),
    onSuccess: (_r, p) => onUnlock(p),
    onError: (e) => toast.error(errMsg(e, "Incorrect Coach PIN")),
  });
  return (
    <div>
      <PageHeading title="Coach Admin" sub="Protected area" />
      <div className="argyle-corner mx-auto max-w-sm space-y-4 rounded-2xl border bg-white p-6 text-center" data-testid="coach-lock-card">
        <div className="mx-auto flex size-14 rotate-45 items-center justify-center rounded-xl bg-navy">
          <Lock className="size-6 -rotate-45 text-carolina" />
        </div>
        <p className="font-extrabold text-navy">Enter Coach PIN</p>
        <PinInput value={pin} onChange={setPin} testId="coach-pin-input" />
        <Button
          data-testid="coach-unlock-button"
          disabled={pin.length !== 4 || check.isPending}
          onClick={() => check.mutate(pin)}
          className="h-14 w-full rounded-xl bg-carolina text-lg font-extrabold text-white hover:bg-[#3a8bc2]"
        >
          Unlock
        </Button>
      </div>
    </div>
  );
}
// ---------------- Drills ----------------
const emptyDrill: DrillBase = {
  name: "", category: "Putting", scoring_type: "numeric", direction: "higher", goal_type: "value", benchmark: 0,
  unit: "", instructions: "", timer_minutes: null, tool: null, decimal: false, step: 1, max_value: null,
};

const parseBench = (s: string, type: ScoringType) => {
  if (type === "time") {
    const [m, sec] = s.split(":");
    return (parseInt(m) || 0) * 60 + (parseInt(sec) || 0);
  }
  return parseFloat(s);
};

function DrillForm({ initial, onSave, saving, submitLabel }: {
  initial: DrillBase; onSave: (d: DrillBase) => void; saving: boolean; submitLabel: string;
}) {
  const [f, setF] = useState<DrillBase>(initial);
  const [bench, setBench] = useState(
    initial.scoring_type === "time" ? formatScore(initial.benchmark, initial) : String(initial.benchmark),
  );
  const [timer, setTimer] = useState(initial.timer_minutes ? String(initial.timer_minutes) : "");
  const set = <K extends keyof DrillBase>(k: K, v: DrillBase[K]) => setF((s) => ({ ...s, [k]: v }));
  const passFail = f.scoring_type === "pass_fail";
  const goal: GoalType = passFail ? "pass" : f.goal_type === "pass" ? "value" : f.goal_type;

  return (
    <form
      className="space-y-3"
      data-testid="drill-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (f.name.trim().length < 2) return toast.error("Drill name is required");
        const b = goal === "value" ? parseBench(bench, f.scoring_type) : passFail ? 1 : 0;
        if (Number.isNaN(b)) return toast.error("Goal must be a number (MM:SS for time drills)");
        onSave({
          ...f,
          name: f.name.trim(),
          goal_type: goal,
          benchmark: b,
          direction: passFail ? "higher" : f.direction,
          timer_minutes: timer ? parseInt(timer) : null,
          step: f.decimal ? 0.1 : f.step || 1,
        });
      }}
    >
      <div className="space-y-1.5">
        <Label className="font-bold text-navy">Drill Name</Label>
        <Input data-testid="drill-name-input" value={f.name} onChange={(e) => set("name", e.target.value)} className="h-12 bg-white" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="font-bold text-navy">Category</Label>
          <Select value={f.category} onValueChange={(v: string) => set("category", v as Category)}>
            <SelectTrigger data-testid="drill-category-select" className="h-12 w-full bg-white dark:border-[#2B5282] dark:bg-[#0E213D]"><SelectValue>{(v) => String(v)}</SelectValue></SelectTrigger>
            <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="font-bold text-navy">Scoring Type</Label>
          <Select value={f.scoring_type} onValueChange={(v: string) => set("scoring_type", v as ScoringType)}>
            <SelectTrigger data-testid="drill-type-select" className="h-12 w-full bg-white dark:border-[#2B5282] dark:bg-[#0E213D]"><SelectValue>{(v) => SCORING_TYPES[v as ScoringType]}</SelectValue></SelectTrigger>
            <SelectContent>{(Object.keys(SCORING_TYPES) as ScoringType[]).map((t) => <SelectItem key={t} value={t}>{SCORING_TYPES[t]}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      {!passFail && (
        <div className="space-y-1.5">
          <Label className="font-bold text-navy">Scoring Direction</Label>
          <div className="grid grid-cols-2 gap-2">
            {(["lower", "higher"] as Direction[]).map((d) => (
              <button
                key={d}
                type="button"
                data-testid={`drill-direction-${d}`}
                onClick={() => set("direction", d)}
                className={`h-12 rounded-xl border-2 text-sm font-extrabold transition-colors duration-150 ${
                  f.direction === d
                    ? "border-carolina bg-carolina text-white"
                    : "border-hair bg-white text-navy dark:border-[#2B5282] dark:bg-[#0E213D]"
                }`}
              >
                {d === "lower" ? "↓ Lower is Better" : "↑ Higher is Better"}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="font-bold text-navy">Goal Type</Label>
          <Select value={goal} onValueChange={(v: string) => set("goal_type", v as GoalType)} disabled={passFail}>
            <SelectTrigger data-testid="drill-goal-type-select" className="h-12 w-full bg-white dark:border-[#2B5282] dark:bg-[#0E213D]"><SelectValue>{(v) => GOAL_TYPES[v as GoalType]}</SelectValue></SelectTrigger>
            <SelectContent>
              <SelectItem value="value">{GOAL_TYPES.value}</SelectItem>
              <SelectItem value="pb">{GOAL_TYPES.pb}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {goal === "value" && (
          <div className="space-y-1.5">
            <Label className="font-bold text-navy">Goal / Benchmark</Label>
            <Input data-testid="drill-benchmark-input" value={bench} onChange={(e) => setBench(e.target.value)}
              placeholder={f.scoring_type === "time" ? "MM:SS" : "e.g. 12"} className="h-12 bg-white" />
          </div>
        )}
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div className="space-y-1.5">
          <Label className="font-bold text-navy">Unit</Label>
          <Input data-testid="drill-unit-input" value={f.unit} onChange={(e) => set("unit", e.target.value)} placeholder="ft, putts" className="h-12 bg-white" />
        </div>
        <div className="space-y-1.5">
          <Label className="font-bold text-navy">Timer (min)</Label>
          <Input data-testid="drill-timer-input" inputMode="numeric" value={timer} onChange={(e) => setTimer(e.target.value.replace(/\D/g, ""))} placeholder="none" className="h-12 bg-white" />
        </div>
        <div className="space-y-1.5">
          <Label className="font-bold text-navy">Decimals</Label>
          <button
            type="button"
            data-testid="drill-decimal-toggle"
            onClick={() => set("decimal", !f.decimal)}
            className={`h-12 w-full rounded-xl border-2 text-sm font-bold ${
              f.decimal
                ? "border-carolina bg-carolina text-white"
                : "border-hair bg-white text-navy dark:border-[#2B5282] dark:bg-[#0E213D]"
            }`}
          >
            {f.decimal ? "On" : "Off"}
          </button>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label className="font-bold text-navy">Instructions</Label>
        <Textarea data-testid="drill-instructions-input" value={f.instructions} onChange={(e) => set("instructions", e.target.value)} className="min-h-24 bg-white" />
      </div>
      <Button type="submit" data-testid="drill-save-button" disabled={saving} className="h-12 w-full rounded-xl bg-carolina font-extrabold text-white hover:bg-[#3a8bc2]">
        {saving ? "Saving…" : submitLabel}
      </Button>
    </form>
  );
}

function DrillAdmin({ pin }: { pin: string }) {
  const qc = useQueryClient();
  const all = useQuery({ queryKey: ["drills", "all"], queryFn: () => apiGet<Drill[]>("/drills?include_archived=true") });
  const [editing, setEditing] = useState<Drill | null>(null);
  const [formKey, setFormKey] = useState(0);
  const refresh = () => qc.invalidateQueries({ queryKey: ["drills"] });

  const add = useMutation({
    mutationFn: (d: DrillBase) => apiPost<Drill>(`/coach/drills?coach_pin=${pin}`, d),
    onSuccess: (d) => { toast.success(`Added "${d.name}"`); refresh(); setFormKey((k) => k + 1); },
    onError: () => toast.error("Could not add drill"),
  });
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: DrillUpdate }) => apiPatch<Drill>(`/coach/drills/${id}?coach_pin=${pin}`, body),
    onSuccess: (d) => { toast.success(`Updated "${d.name}"`); refresh(); setEditing(null); },
    onError: () => toast.error("Could not update drill"),
  });

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="rounded-2xl border bg-white p-4">
        <p className="mb-3 font-extrabold text-navy">Add New Drill</p>
        <DrillForm key={formKey} initial={emptyDrill} onSave={(d) => add.mutate(d)} saving={add.isPending} submitLabel="Add Drill" />
      </div>
      <div className="space-y-2" data-testid="coach-drill-list">
        <p className="font-extrabold text-navy">Drill Library</p>
        {(all.data ?? []).map((d) => (
          <div key={d.id} data-testid={`coach-drill-row-${d.id}`} className={`rounded-xl border bg-white p-3 ${d.archived ? "opacity-60" : ""}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-bold text-navy">{d.name} {d.archived && <span className="text-xs text-lose">(archived)</span>}</p>
                <p className="text-xs text-slate-ink">{d.category} · {SCORING_TYPES[d.scoring_type]} · Goal {goalText(d)}{d.timer_minutes ? ` · ${d.timer_minutes} min timer` : ""}</p>
              </div>
              <DirectionBadge direction={d.direction} className="px-2 py-0.5 text-[10px]" />
            </div>
            <div className="mt-2 flex gap-2">
              <Button size="sm" variant="outline" data-testid={`coach-drill-edit-${d.id}`} className="h-9" onClick={() => setEditing(d)}>
                <Pencil className="size-3.5" /> Edit
              </Button>
              <Button
                size="sm"
                variant="outline"
                data-testid={`coach-drill-archive-${d.id}`}
                className="h-9"
                onClick={() => update.mutate({ id: d.id, body: { archived: !d.archived } })}
              >
                {d.archived ? <><ArchiveRestore className="size-3.5" /> Restore</> : <><Archive className="size-3.5" /> Archive</>}
              </Button>
            </div>
          </div>
        ))}
      </div>
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-lg" data-testid="edit-drill-modal">
          <DialogHeader>
            <DialogTitle className="text-navy">Edit Drill</DialogTitle>
            <DialogDescription>Changes apply to leaderboards and stats immediately.</DialogDescription>
          </DialogHeader>
          {editing && (
            <DrillForm
              key={editing.id}
              initial={editing}
              onSave={(d) => update.mutate({ id: editing.id, body: d })}
              saving={update.isPending}
              submitLabel="Save Changes"
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---------------- Roster ----------------
function RosterAdmin({ pin }: { pin: string }) {
  const qc = useQueryClient();
  const roster = useQuery({ queryKey: ["coach-players", pin], queryFn: () => apiGet<PlayerCoach[]>(`/coach/players?coach_pin=${pin}`) });
  const [name, setName] = useState("");
  const [team, setTeam] = useState<Team>("Men's Team");
  const [newPin, setNewPin] = useState("");
  const [teamFilter, setTeamFilter] = useState<Team | "all">("all");
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["coach-players"] });
    qc.invalidateQueries({ queryKey: ["players"] });
    qc.invalidateQueries({ queryKey: ["leaderboard"] });
  };

  const add = useMutation({
    mutationFn: (b: PlayerCreate) => apiPost<PlayerCoach>(`/coach/players?coach_pin=${pin}`, b),
    onSuccess: (p) => { toast.success(`Added ${p.name}`); setName(""); setNewPin(""); refresh(); },
    onError: () => toast.error("Could not add player"),
  });
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: PlayerUpdate }) => apiPatch<PlayerCoach>(`/coach/players/${id}?coach_pin=${pin}`, body),
    onSuccess: (p) => { toast.success(`Updated ${p.name}`); refresh(); },
    onError: () => toast.error("Update failed — PIN must be 4 digits"),
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiDelete<OkOut>(`/coach/players/${id}?coach_pin=${pin}`),
    onSuccess: () => { toast.success("Player removed from roster"); refresh(); },
  });

  const players = (roster.data ?? []).filter((p) => teamFilter === "all" || p.team === teamFilter);
  const count = (t: Team) => (roster.data ?? []).filter((p) => p.team === t).length;

  return (
    <div className="space-y-5">
      <form
        className="grid gap-3 rounded-2xl border bg-white p-4 sm:grid-cols-[1fr_180px_120px_auto] sm:items-end"
        data-testid="add-player-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim().length < 2) return toast.error("Enter a name");
          if (newPin.length !== 4) return toast.error("PIN must be 4 digits");
          add.mutate({ name: name.trim(), team, pin: newPin });
        }}
      >
        <div className="space-y-1.5">
          <Label className="font-bold text-navy">Player Name</Label>
          <Input data-testid="new-player-name-input" value={name} onChange={(e) => setName(e.target.value)} className="h-12 bg-white" />
        </div>
        <div className="space-y-1.5">
          <Label className="font-bold text-navy">Team</Label>
          <Select value={team} onValueChange={(v: string) => setTeam(v as Team)}>
            <SelectTrigger data-testid="new-player-team-select" className="h-12 w-full bg-white"><SelectValue>{(v) => String(v)}</SelectValue></SelectTrigger>
            <SelectContent>{TEAMS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="font-bold text-navy">PIN</Label>
          <Input data-testid="new-player-pin-input" inputMode="numeric" maxLength={4} value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4))} className="tnum h-12 bg-white" />
        </div>
        <Button type="submit" data-testid="add-player-button" disabled={add.isPending} className="h-12 rounded-xl bg-carolina font-extrabold text-white hover:bg-[#3a8bc2]">
          <UserPlus className="size-4" /> Add Player
        </Button>
      </form>

      <div className="flex flex-wrap items-center gap-2">
        {(["all", ...TEAMS] as const).map((t) => (
          <button
            key={t}
            type="button"
            data-testid={`roster-filter-${t === "all" ? "all" : teamSlug(t)}`}
            onClick={() => setTeamFilter(t)}
            className={`h-10 rounded-full px-4 text-sm font-bold transition-colors duration-150 ${teamFilter === t ? "bg-navy text-white" : "border bg-white text-navy"}`}
          >
            {t === "all" ? `All (${roster.data?.length ?? 0})` : `${t} (${count(t)})`}
          </button>
        ))}
      </div>

      <div className="space-y-2" data-testid="roster-list">
        {players.map((p) => <RosterRow key={p.id} p={p} coachPin={pin} onUpdate={(body) => update.mutate({ id: p.id, body })} onRemove={() => {
          if (window.confirm(`Remove ${p.name} from the active roster? Their history stays in exports.`)) remove.mutate(p.id);
        }} />)}
      </div>
    </div>
  );
}

function RosterRow({ p, coachPin, onUpdate, onRemove }: { p: PlayerCoach; coachPin: string; onUpdate: (b: PlayerUpdate) => void; onRemove: () => void }) {
  const [pin, setPin] = useState(p.pin);
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", await compressImage(file), "headshot.jpg");
      form.append("coach_pin", coachPin);
      return apiUpload<Player>(`/players/${p.id}/photo`, form);
    },
    onSuccess: () => {
      ["players", "coach-players", "leaderboard", "feed", "recap"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      toast.success(`Headshot updated for ${p.name}`);
    },
    onError: (e) => toast.error(errMsg(e, "Could not upload photo")),
  });
  return (
    <div data-testid={`roster-row-${p.id}`} className="flex flex-wrap items-center gap-2 rounded-xl border bg-white p-3">
      <button type="button" data-testid={`roster-photo-button-${p.id}`} onClick={() => fileRef.current?.click()} disabled={upload.isPending}
        aria-label={`Upload headshot for ${p.name}`} className="group relative shrink-0">
        <Avatar name={p.name} photo={p.photo_url} className="size-11" />
        <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full bg-carolina text-white ring-2 ring-white transition-transform duration-150 group-hover:scale-110">
          <Camera className="size-3" />
        </span>
      </button>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic" className="hidden" data-testid={`roster-photo-input-${p.id}`}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = ""; }} />
      <div className="min-w-36 flex-1">
        <p className="font-bold text-navy">{p.name}</p>
        <div className="flex flex-wrap items-center gap-1">
          <TeamBadge team={p.team} />
          <span data-testid={`roster-pin-status-${p.id}`} className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${p.pin_set ? "bg-win-bg text-win" : "bg-ice-2 text-slate-ink"}`}>
            {p.pin_set ? "Private PIN ✓" : "Starting PIN"}
          </span>
        </div>
      </div>
      <Select value={p.team} onValueChange={(v: string) => onUpdate({ team: v as Team })}>
        <SelectTrigger data-testid={`roster-team-select-${p.id}`} className="h-10 w-40 bg-white"><SelectValue>{(v) => String(v)}</SelectValue></SelectTrigger>
        <SelectContent>{TEAMS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
      </Select>
      <Input
        data-testid={`roster-pin-input-${p.id}`}
        inputMode="numeric"
        maxLength={4}
        value={pin}
        placeholder={p.pin_set ? "New" : ""}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
        className="tnum h-10 w-20 bg-white text-center font-bold"
      />
      <Button size="sm" variant="outline" className="h-10" data-testid={`roster-pin-save-${p.id}`} disabled={pin === p.pin || pin.length !== 4}
        onClick={() => {
          if (p.pin_set && !window.confirm(`Reset ${p.name}'s private PIN to ${pin}? They'll pick a new private PIN next time they sign in.`)) return;
          onUpdate({ pin });
        }}>
        {p.pin_set ? "Reset PIN" : "Set PIN"}
      </Button>
      <Button size="sm" variant="outline" className="h-10 text-lose" data-testid={`roster-remove-${p.id}`} onClick={onRemove}>
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
}

// ---------------- Export ----------------
function ExportPanel({ pin }: { pin: string }) {
  return (
    <div className="argyle-corner rounded-2xl border bg-white p-6" data-testid="export-panel">
      <p className="text-lg font-extrabold text-navy">Export Data</p>
      <p className="mt-1 mb-5 text-sm text-slate-ink">
        Downloads every logged drill attempt across the program as a CSV (Date, Player Name, Team, Drill Name, Category,
        Score, Benchmark, Beat Goal Yes/No) — opens directly in Excel or Google Sheets.
      </p>
      <button
        type="button"
        onClick={async () => {
          try {
            const csv = await apiText(`/coach/export.csv?coach_pin=${encodeURIComponent(pin)}`);
            const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
            const a = Object.assign(document.createElement("a"), { href: url, download: "carolina-golf-practice-data.csv" });
            a.click();
            URL.revokeObjectURL(url);
          } catch (e) {
            toast.error(errMsg(e, "Export failed"));
          }
        }}
        data-testid="export-csv-button"
        className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-carolina px-6 text-lg font-extrabold text-white transition-colors duration-150 hover:bg-[#3a8bc2] sm:w-auto"
      >
        <Download className="size-5" /> Export All Data (CSV)
      </button>
    </div>
  );
}

// ---------------- Plans ----------------
function PlanAssign({ pin }: { pin: string }) {
  const roster = useQuery({ queryKey: ["coach-players", pin], queryFn: () => apiGet<PlayerCoach[]>(`/coach/players?coach_pin=${pin}`) });
  const drills = useQuery({ queryKey: ["drills"], queryFn: () => apiGet<Drill[]>("/drills") });
  const today = useQuery({ queryKey: ["today"], queryFn: () => apiGet<TodayOut>("/today") });
  const [target, setTarget] = useState<string>("Men's Team");
  const [drillId, setDrillId] = useState("");
  const [date, setDate] = useState("");
  const day = date || today.data?.date || "";
  const players = roster.data ?? [];
  const targetLabel = (v: string) => (TEAMS.includes(v as Team) ? `Entire ${v}` : players.find((p) => p.id === v)?.name ?? v);

  const assign = useMutation({
    mutationFn: () => apiPost<CreatedOut>(`/coach/plans?coach_pin=${pin}`, { target, drill_id: drillId, date: day }),
    onSuccess: (r) => toast.success(`Assigned to ${r.created} player${r.created === 1 ? "" : "s"}`),
    onError: () => toast.error("Could not assign drill"),
  });

  return (
    <div className="argyle-corner space-y-3 rounded-2xl border bg-white p-4" data-testid="plan-assign-panel">
      <p className="text-lg font-extrabold text-navy">Assign Weekly Practice Plan</p>
      <p className="text-sm text-slate-ink">Push a required drill onto a player's or a whole squad's calendar. It shows with a "Coach Assigned" badge.</p>
      <div className="space-y-1.5">
        <Label className="font-bold text-navy">Assign To</Label>
        <Select value={target} onValueChange={(v: string) => setTarget(v)}>
          <SelectTrigger data-testid="plan-target-select" className="h-12 w-full bg-white"><SelectValue>{(v) => targetLabel(String(v))}</SelectValue></SelectTrigger>
          <SelectContent>
            {TEAMS.map((t) => <SelectItem key={t} value={t}>Entire {t}</SelectItem>)}
            {players.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} · {p.team}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label className="font-bold text-navy">Drill</Label>
        <Select value={drillId} onValueChange={(v: string) => setDrillId(v)}>
          <SelectTrigger data-testid="plan-assign-drill-select" className="h-12 w-full bg-white">
            <SelectValue placeholder="Choose a drill">{(v) => (drills.data ?? []).find((d) => d.id === v)?.name ?? "Choose a drill"}</SelectValue>
          </SelectTrigger>
          <SelectContent>{(drills.data ?? []).map((d) => <SelectItem key={d.id} value={d.id}>{d.name} · {d.category}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label className="font-bold text-navy">Day</Label>
        <Input data-testid="plan-assign-date-input" type="date" value={day} onChange={(e) => setDate(e.target.value)} className="h-12 bg-white" />
      </div>
      <Button data-testid="plan-assign-button" disabled={!drillId || !day || assign.isPending} onClick={() => assign.mutate()}
        className="h-14 w-full rounded-xl bg-carolina text-lg font-extrabold text-white hover:bg-[#3a8bc2]">
        <CalendarPlus className="size-5" /> Assign Drill
      </Button>
    </div>
  );
}

// ---------------- Practice Pulse ----------------
const STATUS: Record<string, { label: string; cls: string }> = {
  behind: { label: "Falling Behind", cls: "bg-lose-bg text-lose" },
  on_track: { label: "On Track", cls: "bg-win-bg text-win" },
  no_assignments: { label: "No Assignments", cls: "bg-ice-2 text-slate-ink" },
};

function PracticePulse({ pin }: { pin: string }) {
  const today = useQuery({ queryKey: ["today"], queryFn: () => apiGet<TodayOut>("/today") });
  const [offset, setOffset] = useState(0);
  const [team, setTeam] = useState<Team | "all">("all");
  const [viewMode, setViewMode] = useState<"matrix" | "cards">("matrix");
  const base = today.data?.date ?? format(new Date(), "yyyy-MM-dd");
  const start = format(addDays(startOfWeek(parseISO(base), { weekStartsOn: 1 }), offset * 7), "yyyy-MM-dd");

  const pulse = useQuery({
    queryKey: ["coach-pulse", pin, start],
    queryFn: () => apiGet<PulseOut>(`/coach/pulse?coach_pin=${pin}&start=${start}`),
    enabled: !!today.data || today.isError,
  });

  const seasonLb = useQuery({
    queryKey: ["coach-pulse-season-pts"],
    queryFn: () => apiGet<LeaderRow[]>("/leaderboard?mode=season&team=all&season=current"),
    staleTime: 60_000,
  });

  const { rounds: powerRounds } = usePowerRounds();
  const toughQuery = useQuery({
    queryKey: ["coach-pulse-tough", "2026-27"],
    queryFn: async () => {
      if (!supabase) return [];
      const [{ data: statsData }, { data: scorecardsData }] = await Promise.all([
        supabase.from("tough_board_stats").select("*").eq("season", "2026-27"),
        supabase.from("tough_board_scorecards").select("player_id, pars, scores").eq("season", "2026-27"),
      ]);
      const byName = new Map<string, any>();
      for (const name of DEFAULT_MENS_ROSTER) {
        byName.set(name.toLowerCase(), { player_id: name, player_name: name, team: "Men" });
      }
      for (const s of statsData || []) {
        if (s.team === "Women") continue;
        byName.set(s.player_name.toLowerCase(), s);
      }
      const rawPlayers = Array.from(byName.values()).map((s: any) => {
        const playerCards = (scorecardsData || []).filter((c: any) => c.player_id === s.player_id);
        const momentum = calculateMomentumStats(playerCards, {
          gasPedalBase: s.gas_pedal_manual ?? null,
          bounceBackMadeBase: s.bounce_back_made ?? 0,
          bounceBackOppsBase: s.bounce_back_opps ?? 0,
        });
        const avgs = calculateScoringAveragesFromPowerRounds(powerRounds, s.player_name);
        return {
          playerId: s.player_id || s.player_name,
          playerName: s.player_name,
          team: "Men" as const,
          stats: {
            scramblePct: s.scramble_pct ?? null,
            sgSand: s.sg_sand ?? null,
            putt3to6Pct: s.putt_3_6_pct ?? null,
            threePuttPct: s.three_putt_pct ?? null,
            girPct: s.gir_pct ?? null,
            qualifyingAvg: avgs.qualifyingAvg,
            tournamentAvg: avgs.tournamentAvg,
            gasPedal: momentum.gasPedal,
            bounceBackPct: momentum.bounceBackPct,
          },
        };
      });
      return rankToughBoardPlayers(rawPlayers);
    },
    staleTime: 60_000,
  });

  const seasonPtsMap = new Map<string, number>();
  for (const r of seasonLb.data ?? []) {
    seasonPtsMap.set(r.player_id, r.value);
  }

  const toughRankMap = new Map<string, number>();
  (toughQuery.data ?? []).forEach((r, idx) => {
    toughRankMap.set(r.playerName.trim().toLowerCase(), idx + 1);
  });

  const rows = (pulse.isError ? [] : pulse.data?.rows ?? []).filter((r) => team === "all" || r.team === team);
  const assigned = rows.reduce((a, r) => a + r.assigned, 0);
  const done = rows.reduce((a, r) => a + r.assigned_done, 0);
  const behind = rows.filter((r) => r.status === "behind").length;
  const active = rows.filter((r) => r.logged > 0).length;
  const pct = assigned ? Math.round((done / assigned) * 100) : 0;
  const qc = useQueryClient();
  const behindIds = rows.filter((r) => r.status === "behind").map((r) => r.player_id);

  const nudge = useMutation({
    mutationFn: (ids: string[]) => apiPost<NudgeOut>(`/coach/nudge?coach_pin=${pin}`, { start, player_ids: ids } satisfies NudgeIn),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["coach-pulse"] });
      if (r.sent) toast.success(`Reminder sent to ${r.sent} player${r.sent === 1 ? "" : "s"}${r.skipped ? ` · ${r.skipped} already nudged in the last hour` : ""}`);
      else if (r.skipped) toast.info("Already nudged in the last hour — give them a minute");
      else toast.info("No overdue assigned drills to remind about");
    },
    onError: (e) => toast.error(errMsg(e, "Could not send reminder")),
  });

  return (
    <div className="space-y-4" data-testid="practice-pulse">
      <div className="flex items-center justify-between gap-2 rounded-2xl border bg-white p-2">
        <Button variant="ghost" data-testid="pulse-prev-week" onClick={() => setOffset((o) => o - 1)} className="h-11 px-2 font-bold text-navy">
          <ChevronLeft className="size-5" /> Prev
        </Button>
        <p className="text-center text-sm font-extrabold text-navy" data-testid="pulse-week-label">
          {format(parseISO(start), "MMM d")} – {format(addDays(parseISO(start), 6), "MMM d, yyyy")}
        </p>
        <Button variant="ghost" data-testid="pulse-next-week" onClick={() => setOffset((o) => o + 1)} className="h-11 px-2 font-bold text-navy">
          Next <ChevronRight className="size-5" />
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid flex-1 min-w-[210px] grid-cols-4 gap-1 rounded-xl bg-ice-2 p-1">
          {(["all", ...TEAMS] as const).map((t) => (
            <button key={t} type="button" data-testid={`pulse-team-${t === "all" ? "all" : teamSlug(t)}`} onClick={() => setTeam(t)}
              className={`h-9 rounded-lg text-xs font-bold transition-colors duration-150 ${team === t ? "bg-navy text-white" : "text-navy hover:bg-white"}`}>
              {t === "all" ? "All" : teamShort(t)}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-xl bg-ice-2 p-1">
          <button
            type="button"
            onClick={() => setViewMode("matrix")}
            className={`h-9 rounded-lg px-3 text-xs font-extrabold transition-colors ${viewMode === "matrix" ? "bg-carolina text-white" : "text-navy hover:bg-white"}`}
          >
            3-Sec Matrix
          </button>
          <button
            type="button"
            onClick={() => setViewMode("cards")}
            className={`h-9 rounded-lg px-3 text-xs font-extrabold transition-colors ${viewMode === "cards" ? "bg-carolina text-white" : "text-navy hover:bg-white"}`}
          >
            Detail Cards
          </button>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div className="argyle-bg rounded-xl p-3 text-white" data-testid="pulse-card-completion">
          <p className="tnum text-2xl font-extrabold">{assigned ? `${pct}%` : "—"}</p>
          <p className="text-[11px] font-semibold text-white/75">Assigned drills done ({done}/{assigned})</p>
        </div>
        <div className="rounded-xl border bg-white p-3" data-testid="pulse-card-behind">
          <p className="tnum text-2xl font-extrabold text-lose">{behind}</p>
          <p className="text-[11px] font-semibold text-slate-ink">Falling behind</p>
        </div>
        <div className="rounded-xl border bg-white p-3" data-testid="pulse-card-active">
          <p className="tnum text-2xl font-extrabold text-navy">{active}/{rows.length}</p>
          <p className="text-[11px] font-semibold text-slate-ink">Logged a drill this week</p>
        </div>
      </div>

      {behindIds.length > 0 && (
        <Button data-testid="pulse-nudge-all-button" disabled={nudge.isPending} onClick={() => nudge.mutate(behindIds)}
          className="h-12 w-full rounded-xl bg-navy font-extrabold text-white transition-transform duration-100 hover:bg-[#1c3a69] active:scale-[0.98]">
          <BellRing className="size-4 text-[#F2B705]" /> Nudge All {behindIds.length} Falling Behind
        </Button>
      )}

      {pulse.isLoading && <p className="text-slate-ink">Loading pulse…</p>}

      {viewMode === "matrix" ? (
        <div className="overflow-x-auto rounded-2xl border bg-white" data-testid="pulse-matrix-table">
          <div className="grid min-w-[440px] grid-cols-[minmax(0,1.4fr)_86px_54px_62px_58px] border-b bg-ice px-3 py-2.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-ink">
            <span>Player</span>
            <span>Last Log</span>
            <span className="text-right">Week</span>
            <span className="text-right">Pts</span>
            <span className="text-right">Tough</span>
          </div>
          {rows.map((r) => {
            const pts = seasonPtsMap.get(r.player_id) ?? 0;
            const tRank = toughRankMap.get(r.name.trim().toLowerCase());
            const stale = !r.last_practice || r.status === "behind";
            return (
              <div
                key={r.player_id}
                className={cn(
                  "grid min-w-[440px] grid-cols-[minmax(0,1.4fr)_86px_54px_62px_58px] items-center border-b px-3 py-2.5 text-xs last:border-b-0",
                  r.status === "behind" && "bg-lose-bg/35",
                )}
              >
                <div className="min-w-0 pr-2">
                  <p className="truncate font-extrabold text-navy">{r.name}</p>
                  <p className="text-[10px] font-semibold text-slate-ink">
                    {teamShort(r.team)}
                    {r.assigned > 0 ? ` · Plan ${r.assigned_done}/${r.assigned}` : ""}
                  </p>
                </div>
                <span className={cn("tnum font-bold", stale ? "text-lose" : "text-navy")}>
                  {r.last_practice ? format(parseISO(r.last_practice), "MMM d") : "Never"}
                </span>
                <span className="tnum text-right font-extrabold text-navy">{r.logged}</span>
                <span className="tnum text-right font-bold text-[#1e5f8e]">{pts}</span>
                <span className="tnum text-right font-extrabold text-navy">{tRank ? `#${tRank}` : "—"}</span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2" data-testid="pulse-list">
          {rows.map((r) => {
            const p = r.assigned ? Math.round((r.assigned_done / r.assigned) * 100) : 0;
            return (
              <div key={r.player_id} data-testid={`pulse-row-${r.player_id}`} className="rounded-xl border bg-white p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-navy">{r.name}</p>
                    <TeamBadge team={r.team} />
                  </div>
                  <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS[r.status].cls}`}>
                    {r.status === "behind" ? <AlertTriangle className="size-3" /> : r.status === "on_track" ? <CheckCircle2 className="size-3" /> : null}
                    {STATUS[r.status].label}
                  </span>
                </div>
                {r.assigned > 0 && (
                  <div className="mt-2">
                    <div className="flex justify-between text-[11px] font-semibold text-slate-ink">
                      <span>Coach-assigned: {r.assigned_done}/{r.assigned}{r.overdue ? ` · ${r.overdue} overdue` : ""}</span>
                      <span>{p}%</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-ice-2">
                      <div className={`h-full rounded-full transition-[width] duration-500 ${r.status === "behind" ? "bg-lose" : "bg-carolina"}`} style={{ width: `${p}%` }} />
                    </div>
                  </div>
                )}
                <p className="mt-2 text-xs text-slate-ink">
                  {r.logged} drill{r.logged === 1 ? "" : "s"} logged · {r.days_practiced} day{r.days_practiced === 1 ? "" : "s"} practiced
                  {r.planned > r.assigned ? ` · own plan ${r.planned_done - r.assigned_done}/${r.planned - r.assigned}` : ""}
                  {" · "}last practice {r.last_practice ? format(parseISO(r.last_practice), "MMM d") : "never"}
                </p>
                {(r.status === "behind" || r.nudged_at) && (
                  <div className="mt-2 flex items-center justify-between gap-2 border-t pt-2">
                    <span className="text-[11px] font-semibold text-slate-ink" data-testid={`pulse-nudged-at-${r.player_id}`}>
                      {r.nudged_at ? `Reminder sent ${timeAgo(r.nudged_at)}` : "No reminder sent this week"}
                    </span>
                    {r.status === "behind" && (
                      <Button size="sm" variant="outline" data-testid={`pulse-nudge-${r.player_id}`} disabled={nudge.isPending}
                        onClick={() => nudge.mutate([r.player_id])} className="h-9 shrink-0 bg-white font-bold text-navy">
                        <BellRing className="size-3.5 text-carolina" /> Nudge
                      </Button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------- Coach PIN ----------------
function CoachPinPanel({ pin, onChanged }: { pin: string; onChanged: (p: string) => void }) {
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const change = useMutation({
    mutationFn: () => apiPost<OkOut>(`/coach/pin?coach_pin=${pin}`, { new_pin: next }),
    onSuccess: () => {
      toast.success("Coach PIN updated — share it only with your coaching staff");
      onChanged(next);
      setNext("");
      setConfirm("");
    },
    onError: (e) => toast.error(errMsg(e, "Could not change Coach PIN")),
  });
  return (
    <div className="argyle-corner space-y-3 rounded-2xl border bg-white p-6" data-testid="coach-pin-panel">
      <p className="flex items-center gap-2 text-lg font-extrabold text-navy"><KeyRound className="size-5 text-carolina" /> Change Coach PIN</p>
      <p className="text-sm text-slate-ink">Replace the default 9999 with your own private code. After 5 wrong tries, PIN entry locks for 5 minutes.</p>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="font-bold text-navy">New PIN</Label>
          <PinInput value={next} onChange={setNext} testId="new-coach-pin-input" />
        </div>
        <div className="space-y-1.5">
          <Label className="font-bold text-navy">Confirm</Label>
          <PinInput value={confirm} onChange={setConfirm} testId="confirm-coach-pin-input" />
        </div>
      </div>
      {confirm.length === 4 && confirm !== next && <p className="text-sm font-semibold text-lose">PINs don't match.</p>}
      <Button data-testid="change-coach-pin-button" disabled={next.length !== 4 || confirm !== next || change.isPending} onClick={() => change.mutate()}
        className="h-12 w-full rounded-xl bg-navy font-extrabold text-white hover:bg-[#1c3a69]">
        Save New Coach PIN
      </Button>
    </div>
  );
}

// ---------------- Score edit history ----------------
function ScoreHistoryPanel({ pin }: { pin: string }) {
  const qc = useQueryClient();
  const hist = useQuery({ queryKey: ["deleted-scores", pin], queryFn: () => apiGet<DeletedAttemptView[]>(`/coach/deleted-scores?coach_pin=${pin}`) });
  const restore = useMutation({
    mutationFn: (id: string) => apiPost<OkOut>(`/coach/attempts/${id}/restore?coach_pin=${pin}`, {}),
    onSuccess: () => {
      ["deleted-scores", "stats", "leaderboard", "feed", "recap"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      toast.success("Score restored");
    },
    onError: (e) => toast.error(errMsg(e, "Could not restore score")),
  });
  const rows = hist.isError ? [] : hist.data ?? [];
  return (
    <div className="argyle-corner space-y-3 rounded-2xl border bg-white p-6" data-testid="score-history-panel">
      <p className="flex items-center gap-2 text-lg font-extrabold text-navy"><History className="size-5 text-carolina" /> Score Edit History</p>
      <p className="text-sm text-slate-ink">Every score removed from stats and leaderboards — who removed it and when. Restore any mistake with one tap.</p>
      {hist.isLoading && <p className="text-sm text-slate-ink">Loading…</p>}
      {!hist.isLoading && rows.length === 0 && <p className="rounded-xl bg-ice p-3 text-sm text-slate-ink" data-testid="score-history-empty">No scores have been removed.</p>}
      <div className="space-y-2">
        {rows.map((a) => (
          <div key={a.id} data-testid={`score-history-row-${a.id}`} className="flex items-start gap-3 rounded-xl border bg-ice p-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm text-navy">
                <b>{a.player_name}</b> · {a.drill_name}: <b className="tnum">{formatScore(a.score, a)}</b>
              </p>
              <p className="text-xs text-slate-ink">
                Logged {prettyDate(a.date)} · removed by{" "}
                <span className={`font-bold ${a.deleted_by === "coach" ? "text-navy" : "text-[#1e5f8e]"}`}>{a.deleted_by === "coach" ? "Coach" : "Player"}</span>
                {a.deleted_at ? ` ${timeAgo(a.deleted_at)}` : ""}
              </p>
            </div>
            <Button size="sm" variant="outline" data-testid={`score-restore-${a.id}`} disabled={restore.isPending} onClick={() => restore.mutate(a.id)} className="h-9 shrink-0 bg-white">
              <RotateCcw className="size-3.5" /> Restore
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------- Seasons ----------------
function SeasonsPanel({ pin }: { pin: string }) {
  const qc = useQueryClient();
  const { data, isLoading } = useSeasons();
  const [editing, setEditing] = useState<Season | null>(null);
  const [form, setForm] = useState<SeasonBase>({ name: "", start: "", end: "" });
  const reset = () => { setEditing(null); setForm({ name: "", start: "", end: "" }); };
  const refresh = () => ["seasons", "leaderboard", "recap"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const save = useMutation({
    mutationFn: () => editing
      ? apiPut<Season>(`/coach/seasons/${editing.id}?coach_pin=${pin}`, form)
      : apiPost<Season>(`/coach/seasons?coach_pin=${pin}`, form),
    onSuccess: () => { toast.success(editing ? "Season updated" : "Season added"); reset(); refresh(); },
    onError: (e) => toast.error(errMsg(e, "Could not save season")),
  });
  const archive = useMutation({
    mutationFn: (id: string) => apiDelete<OkOut>(`/coach/seasons/${id}?coach_pin=${pin}`),
    onSuccess: () => { toast.success("Season removed — scores are kept"); reset(); refresh(); },
    onError: (e) => toast.error(errMsg(e, "Could not remove season")),
  });
  const seasons = data?.seasons ?? [];
  const valid = form.name.trim() && form.start && form.end && form.start <= form.end;

  return (
    <div className="argyle-corner space-y-3 rounded-2xl border bg-white p-6" data-testid="seasons-panel">
      <p className="flex items-center gap-2 text-lg font-extrabold text-navy"><CalendarRange className="size-5 text-carolina" /> Seasons</p>
      <p className="text-sm text-slate-ink">Set season dates so leaderboards and Season Recaps cover one season at a time. Players can still pick past seasons or All Time.</p>
      {isLoading && <p className="text-sm text-slate-ink">Loading…</p>}
      {!isLoading && seasons.length === 0 && (
        <p className="rounded-xl bg-ice p-3 text-sm text-slate-ink" data-testid="seasons-empty">No seasons yet — leaderboards show all-time results.</p>
      )}
      <div className="space-y-2">
        {seasons.map((s) => (
          <div key={s.id} data-testid={`season-row-${s.id}`} className="flex items-center gap-3 rounded-xl border bg-ice p-3">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 font-bold text-navy">
                {s.name}
                {s.id === data?.current_id && <span className="rounded-full bg-carolina px-2 py-0.5 text-[10px] font-extrabold text-white uppercase" data-testid={`season-current-badge-${s.id}`}>Current</span>}
              </p>
              <p className="text-xs text-slate-ink">{seasonRange(s)}</p>
            </div>
            <Button size="sm" variant="outline" data-testid={`season-edit-${s.id}`} className="h-9 bg-white"
              onClick={() => { setEditing(s); setForm({ name: s.name, start: s.start, end: s.end }); }}>
              <Pencil className="size-3.5" />
            </Button>
            <Button size="sm" variant="outline" data-testid={`season-remove-${s.id}`} className="h-9 bg-white text-lose" disabled={archive.isPending}
              onClick={() => { if (window.confirm(`Remove “${s.name}”? Scores stay — only the date range is removed.`)) archive.mutate(s.id); }}>
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        ))}
      </div>
      <div className="space-y-3 rounded-xl border border-dashed p-3" data-testid="season-form">
        <p className="text-sm font-extrabold text-navy">{editing ? `Edit ${editing.name}` : "Add a season"}</p>
        <div className="space-y-1.5">
          <Label className="font-bold text-navy">Name</Label>
          <Input data-testid="season-name-input" value={form.name} maxLength={40} placeholder="e.g. Spring 2026"
            onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-12" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="font-bold text-navy">Start</Label>
            <Input type="date" data-testid="season-start-input" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} className="h-12" />
          </div>
          <div className="space-y-1.5">
            <Label className="font-bold text-navy">End</Label>
            <Input type="date" data-testid="season-end-input" value={form.end} min={form.start || undefined} onChange={(e) => setForm({ ...form, end: e.target.value })} className="h-12" />
          </div>
        </div>
        {form.start && form.end && form.start > form.end && <p className="text-sm font-semibold text-lose">End date must be on or after the start.</p>}
        <div className="flex gap-2">
          <Button data-testid="season-save-button" disabled={!valid || save.isPending} onClick={() => save.mutate()}
            className="h-12 flex-1 rounded-xl bg-navy font-extrabold text-white hover:bg-[#1c3a69]">
            {editing ? "Save Season" : "Add Season"}
          </Button>
          {editing && <Button variant="outline" data-testid="season-cancel-button" onClick={reset} className="h-12 rounded-xl">Cancel</Button>}
        </div>
      </div>
    </div>
  );
}
// ---------------- Men's Power Rankings Admin ----------------
// ---------------- Men's Power Rankings Admin ----------------
function PowerRankingsAdmin({ pin }: { pin: string }) {
  const { rounds, isLoading } = usePowerRounds();
  const save = useSavePowerRounds(pin);
  // Replace the shared rounds array (all phones pick it up); toasts only once the server accepts it.
    const saveRounds = (
    next: PowerRound[],
    ok: string,
    after?: () => void,
    notify?: { title: string; message: string },
  ) =>
    save.mutate(
      { rounds: next, notifyTitle: notify?.title, notifyMessage: notify?.message },
      {
        onSuccess: () => { after?.(); toast.success(ok); },
        onError: (e) => toast.error(errMsg(e, "Could not save Power Rankings")),
      },
    );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [roundName, setRoundName] = useState("");
  const [roundDate, setRoundDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [roundType, setRoundType] = useState<RoundType>("Qualifying");
  const [scoresText, setScoresText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const playerNames = Array.from(new Set(rounds.flatMap((r) => Object.keys(r.scores))));
  const sortedRounds = [...rounds].sort((a, b) => b.date.localeCompare(a.date));

  const clearForm = () => {
    setEditingId(null);
    setRoundName("");
    setRoundDate(new Date().toISOString().slice(0, 10));
    setRoundType("Qualifying");
    setScoresText("");
  };

  const handleCsvUpload = async (file: File) => {
    const text = await file.text();
    const parsed = parsePowerRankingsCsv(text);
    if (parsed.length === 0) {
      toast.error("Could not find 'Tournament ,#' score table in CSV");
      return;
    }
    saveRounds(parsed, `Imported ${parsed.length} Men's rounds into Power Rankings!`, clearForm);
  };

  const handleSaveRound = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roundName.trim()) return toast.error("Enter a round name (e.g., Q 11.2.26 or UNC Invite Rd 1)");
    const scores: Record<string, number> = {};
    scoresText.split(/\r?\n/).forEach((line) => {
      const [rawP, rawS] = line.split(/[:,-]/).map((s) => s.trim());
      const val = parseFloat(rawS);
      if (rawP && !Number.isNaN(val)) scores[rawP] = val;
    });
    if (Object.keys(scores).length < 2) {
      return toast.error("Enter at least 2 player scores (e.g., Carson Bertagnole: 69)");
    }

    const updatedRound: PowerRound = {
      id: editingId ?? `r_${Date.now()}`,
      name: roundName.trim(),
      date: roundDate,
      type: roundType,
      scores,
    };

    const next = editingId
      ? rounds.map((r) => (r.id === editingId ? updatedRound : r))
      : [...rounds, updatedRound];

       saveRounds(
      next,
      `${editingId ? "Updated" : "Added"} ${updatedRound.name} (${roundType === "Tournament" ? "1.5x" : "1.0x"})`,
      clearForm,
      !editingId
        ? {
            title: "Men's Power Rankings Updated",
            message: `${updatedRound.name} (${roundType}) scores are in — check the new rankings!`,
          }
        : undefined,
    );
  };

  const handleEditClick = (r: PowerRound) => {
    setEditingId(r.id);
    setRoundName(r.name);
    setRoundDate(r.date);
    setRoundType(r.type);
    setScoresText(
      Object.entries(r.scores)
        .map(([player, score]) => `${player}: ${score}`)
        .join("\n"),
    );
  };

  const handleDeleteClick = (r: PowerRound) => {
    if (!window.confirm(`Delete "${r.name}"? Power Rankings will recalculate immediately.`)) return;
    const next = rounds.filter((item) => item.id !== r.id);
    saveRounds(next, `Deleted ${r.name}`, () => { if (editingId === r.id) clearForm(); });
  };

  return (
    <div className="argyle-corner space-y-4 rounded-2xl border bg-white p-6" data-testid="power-rankings-admin">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-lg font-extrabold text-navy">Men&apos;s Power Rankings &amp; Rounds</p>
          <p className="text-sm text-slate-ink">
            {isLoading ? "Loading" : rounds.length} rounds active · Tournaments 1.5x · Qualifying 1.0x · 4-week time decay
          </p>
        </div>
        <div className="flex gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleCsvUpload(f);
              e.target.value = "";
            }}
          />
          <Button type="button" variant="outline" className="h-10 font-bold text-navy" onClick={() => fileRef.current?.click()}>
            Upload CSV
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-10 text-xs text-slate-ink"
            onClick={() => {
              if (!window.confirm("Reset to the default spreadsheet rounds for every phone?")) return;
              saveRounds(INITIAL_POWER_ROUNDS, "Reset to default spreadsheet data", clearForm);
            }}
          >
            Reset
          </Button>
        </div>
      </div>

      {/* Add / Edit Round Form */}
      <form onSubmit={handleSaveRound} className="space-y-3 rounded-xl border border-dashed p-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-extrabold text-navy">
            {editingId ? `Editing: ${roundName}` : "Add New Men's Round"}
          </p>
          {editingId && (
            <button type="button" onClick={clearForm} className="text-xs font-bold text-lose hover:underline">
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Label className="text-xs font-bold text-navy">Round Name</Label>
            <Input
              value={roundName}
              onChange={(e) => setRoundName(e.target.value)}
              placeholder="e.g. Q 11.4.26 or ACC Rd 1"
              className="h-11 bg-white"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-bold text-navy">Date</Label>
            <Input
              type="date"
              value={roundDate}
              onChange={(e) => setRoundDate(e.target.value)}
              className="h-11 bg-white"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-bold text-navy">Weight Type</Label>
            <Select value={roundType} onValueChange={(v: string) => setRoundType(v as RoundType)}>
              <SelectTrigger className="h-11 w-full bg-white font-bold text-navy">
                <SelectValue>
                  {(v) => (v === "Tournament" ? "Tournament (1.5x)" : "Qualifying (1.0x)")}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Qualifying">Qualifying (1.0x)</SelectItem>
                <SelectItem value="Tournament">Tournament (1.5x)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-bold text-navy">Player Scores (one per line: Name: Score)</Label>
            {playerNames.length > 0 && (
              <button
                type="button"
                className="text-xs font-bold text-carolina hover:underline"
                onClick={() => setScoresText(playerNames.map((n) => `${n}: `).join("\n"))}
              >
                Pre-fill Men&apos;s Roster
              </button>
            )}
          </div>
          <Textarea
            value={scoresText}
            onChange={(e) => setScoresText(e.target.value)}
            placeholder={"Carson Bertagnole: 68\nNiall Sheils Donegan: 70\nGrant Roscich: 71"}
            className="min-h-28 bg-white font-mono text-xs"
          />
        </div>

        <Button type="submit" data-testid="power-round-save-button" disabled={save.isPending} className="h-11 w-full rounded-xl bg-navy font-extrabold text-white hover:bg-[#1c3a69]">
          {editingId ? "Update Round & Recalculate" : "Save Round & Recalculate Rankings"}
        </Button>
      </form>

      {/* Round History List */}
      <div className="space-y-2">
        <p className="text-sm font-extrabold text-navy">Round History ({sortedRounds.length})</p>
        <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
          {sortedRounds.map((r) => (
            <div
              key={r.id}
              className={cn(
                "flex items-center justify-between gap-2 rounded-xl border p-3",
                editingId === r.id ? "border-carolina bg-[#EBF4FA]/70" : "bg-ice",
              )}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="truncate text-sm font-bold text-navy">{r.name}</p>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-extrabold",
                      r.type === "Tournament"
                        ? "bg-carolina text-white"
                        : "bg-ice-2 text-navy",
                    )}
                  >
                    {r.type === "Tournament" ? "Tournament 1.5x" : "Qualifying 1.0x"}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-ink">
                  {prettyDate(r.date)} · {Object.keys(r.scores).length} players
                </p>
              </div>
              <div className="flex shrink-0 gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-9 bg-white px-2.5 font-bold text-navy"
                  onClick={() => handleEditClick(r)}
                >
                  <Pencil className="size-3.5" /> Edit
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-9 bg-white px-2.5 text-lose"
                  onClick={() => handleDeleteClick(r)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
// ---------------- Qualifying Leaderboard Admin ----------------
function QualifyingAdmin({ pin }: { pin: string }) {
  const qc = useQueryClient();
  const { qualifying } = useQualifyingState();
  const saveQualifying = useSaveQualifyingState();
  const { rounds: loadedPowerRounds } = usePowerRounds();
  const savePowerRounds = useSavePowerRounds(pin);

  const [titleInput, setTitleInput] = useState(qualifying.title);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [roundLabel, setRoundLabel] = useState("");
  const [roundDate, setRoundDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [scoresText, setScoresText] = useState("");

  const activeTitle = titleInput || qualifying.title;

  const clearForm = () => {
    setEditingId(null);
    setRoundLabel("");
    setRoundDate(new Date().toISOString().slice(0, 10));
    setScoresText("");
  };

  const getLatestPowerRounds = (): PowerRound[] => {
    const cached = qc.getQueryData<PowerRound[]>(POWER_ROUNDS_KEY);
    return cached && cached.length > 0 ? cached : loadedPowerRounds;
  };

  const syncRoundToPowerRankings = (
    round: QualifyingRound,
    qualifierTitle: string,
    isNew: boolean,
  ) => {
    if (Object.keys(round.scores).length < 2) {
      toast.info("Saved to Qualifying (enter 2+ players to include in Power Rankings)");
      return;
    }

    const currentPower = getLatestPowerRounds();
    const powerEntry: PowerRound = {
      id: round.id,
      name: `${qualifierTitle} · ${round.label}`,
      date: round.date,
      type: "Qualifying",
      scores: round.scores,
    };

    const exists = currentPower.some((r) => r.id === round.id);
    const nextPower = exists
      ? currentPower.map((r) => (r.id === round.id ? powerEntry : r))
      : [...currentPower, powerEntry];

    savePowerRounds.mutate(
      {
        rounds: nextPower,
        notifyTitle: isNew ? `${qualifierTitle} (${round.label})` : undefined,
        notifyMessage: isNew
          ? `${round.label} scores posted — Qualifying & Power Rankings updated!`
          : undefined,
      },
      {
        onSuccess: () => {
          toast.success(`${round.label} synced to Power Rankings!`);
        },
        onError: (e) => {
          toast.error(errMsg(e, "Saved Qualifying, but Power Rankings sync failed"));
        },
      },
    );
  };

  const handleSaveTitle = () => {
    const trimmed = titleInput.trim();
    if (!trimmed) return toast.error("Enter a qualifier title");
    saveQualifying.mutate(
      { ...qualifying, title: trimmed },
      { onSuccess: () => toast.success(`Qualifier title set to "${trimmed}"`) },
    );
  };

  const handleSaveRound = (e: React.FormEvent) => {
    e.preventDefault();
    const label = roundLabel.trim() || `Round ${qualifying.rounds.length + 1}`;
    const scores: Record<string, number> = {};

    scoresText.split(/\r?\n/).forEach((line) => {
      const [rawP, rawS] = line.split(/[:,-]/).map((s) => s.trim());
      const val = parseFloat(rawS);
      if (rawP && !Number.isNaN(val)) scores[rawP] = val;
    });

    if (Object.keys(scores).length === 0) {
      return toast.error("Enter at least 1 player score (e.g., Carson Bertagnole: 67)");
    }

    const finalTitle = activeTitle.trim() || qualifying.title;
    const isNew = !editingId;
    const updatedRound: QualifyingRound = {
      id: editingId ?? `q_${Date.now()}`,
      label,
      date: roundDate,
      scores,
    };

    const nextRounds = editingId
      ? qualifying.rounds.map((r) => (r.id === editingId ? updatedRound : r))
      : [...qualifying.rounds, updatedRound];

    saveQualifying.mutate(
      { title: finalTitle, rounds: nextRounds },
      {
        onSuccess: () => {
          syncRoundToPowerRankings(updatedRound, finalTitle, isNew);
          clearForm();
        },
      },
    );
  };

  const handleEditRound = (r: QualifyingRound) => {
    setEditingId(r.id);
    setRoundLabel(r.label);
    setRoundDate(r.date);
    setScoresText(
      Object.entries(r.scores)
        .map(([player, score]) => `${player}: ${score}`)
        .join("\n"),
    );
  };

  const handleDeleteRound = (r: QualifyingRound) => {
    if (!window.confirm(`Delete "${r.label}" from ${qualifying.title}?`)) return;
    const nextRounds = qualifying.rounds.filter((item) => item.id !== r.id);
    saveQualifying.mutate(
      { ...qualifying, rounds: nextRounds },
      {
        onSuccess: () => {
          const currentPower = getLatestPowerRounds();
          const nextPower = currentPower.filter((item) => item.id !== r.id);
          if (nextPower.length !== currentPower.length) {
            savePowerRounds.mutate({ rounds: nextPower });
          }
          toast.success(`Deleted ${r.label}`);
          if (editingId === r.id) clearForm();
        },
      },
    );
  };
  return (
    <div className="argyle-corner space-y-4 rounded-2xl border bg-white p-6" data-testid="qualifying-admin">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-lg font-extrabold text-navy">Qualifying Leaderboard</p>
          <p className="text-sm text-slate-ink">
            {qualifying.rounds.length} round{qualifying.rounds.length === 1 ? "" : "s"} active · Auto-syncs to Power Rankings (1.0x)
          </p>
        </div>
        {qualifying.rounds.length > 0 && (
          <Button
            type="button"
            variant="outline"
            className="h-10 text-xs text-lose"
            onClick={() => {
              if (!window.confirm("Clear rounds to start a new qualifier? (Rounds stay saved in Power Rankings history.)")) return;
              saveQualifying.mutate(
                { title: activeTitle.trim() || qualifying.title, rounds: [] },
                { onSuccess: () => { clearForm(); toast.success("Started fresh qualifier"); } },
              );
            }}
          >
            New Qualifier (Clear Rounds)
          </Button>
        )}
      </div>

      {/* Active Qualifier Title */}
      <div className="space-y-1.5 rounded-xl bg-ice p-3">
        <Label className="text-xs font-bold text-navy">Active Qualifier Title</Label>
        <div className="flex gap-2">
          <Input
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            placeholder="e.g. Amer Ari Invitational Qualifying"
            className="h-11 bg-white font-semibold"
          />
          <Button
            type="button"
            onClick={handleSaveTitle}
            disabled={saveQualifying.isPending}
            className="h-11 shrink-0 rounded-xl bg-carolina px-4 font-extrabold text-white hover:bg-[#3a8bc2]"
          >
            Save Title
          </Button>
        </div>
      </div>

      {/* Add / Edit Round Form */}
      <form onSubmit={handleSaveRound} className="space-y-3 rounded-xl border border-dashed p-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-extrabold text-navy">
            {editingId ? `Editing: ${roundLabel}` : `Add Round ${qualifying.rounds.length + 1}`}
          </p>
          {editingId && (
            <button type="button" onClick={clearForm} className="text-xs font-bold text-lose hover:underline">
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-xs font-bold text-navy">Round Label</Label>
            <Input
              value={roundLabel}
              onChange={(e) => setRoundLabel(e.target.value)}
              placeholder={`Round ${qualifying.rounds.length + 1}`}
              className="h-11 bg-white"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-bold text-navy">Date</Label>
            <Input
              type="date"
              value={roundDate}
              onChange={(e) => setRoundDate(e.target.value)}
              className="h-11 bg-white"
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-bold text-navy">Player Gross Scores (Name: Score)</Label>
            <button
              type="button"
              className="text-xs font-bold text-carolina hover:underline"
              onClick={() => setScoresText(DEFAULT_MENS_ROSTER.map((n) => `${n}: `).join("\n"))}
            >
              Pre-fill Men&apos;s Roster
            </button>
          </div>
          <Textarea
            value={scoresText}
            onChange={(e) => setScoresText(e.target.value)}
            placeholder={"Carson Bertagnole: 67\nNiall Sheils Donegan: 69\nGrant Roscich: 70"}
            className="min-h-28 bg-white font-mono text-xs"
          />
        </div>

        <Button
          type="submit"
          disabled={saveQualifying.isPending || savePowerRounds.isPending}
          className="h-11 w-full rounded-xl bg-navy font-extrabold text-white hover:bg-[#1c3a69]"
        >
          {editingId ? "Update Round & Sync Power Rankings" : "Save Round & Sync Power Rankings"}
        </Button>
      </form>

      {/* Qualifying Rounds List */}
      {qualifying.rounds.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-extrabold text-navy">Rounds ({qualifying.rounds.length})</p>
          <div className="space-y-2">
            {qualifying.rounds.map((r) => (
              <div
                key={r.id}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-xl border p-3",
                  editingId === r.id ? "border-carolina bg-[#EBF4FA]/70" : "bg-ice",
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-navy">{r.label}</p>
                  <p className="text-xs text-slate-ink">
                    {prettyDate(r.date)} · {Object.keys(r.scores).length} players
                  </p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-9 bg-white px-2.5 font-bold text-navy"
                    onClick={() => handleEditRound(r)}
                  >
                    <Pencil className="size-3.5" /> Edit
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-9 bg-white px-2.5 text-lose"
                    onClick={() => handleDeleteRound(r)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
// ---------------- 3,4,5 Putting Drill Tracker Admin ----------------
function parseFractionInput(raw: string): { makes: number; opps: number } | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const m = cleaned.match(/^(\d+)\s*[/\-\s]\s*(\d+)$/);
  if (!m) return null;
  const makes = parseInt(m[1], 10);
  const opps = parseInt(m[2], 10);
  if (Number.isNaN(makes) || Number.isNaN(opps) || opps <= 0 || makes < 0 || makes > opps) {
    return null;
  }
  return { makes, opps };
}

function Drill345Admin({ pin }: { pin: string }) {
  const { state, isLoading } = useDrill345State();
  const save = useSaveDrill345State(pin);
  const [mode, setMode] = useState<"session" | "edit">("session");
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [notifyTeam, setNotifyTeam] = useState(false);

  const standings = computeDrill345Standings(state.records);
  const byName = new Map(state.records.map((r) => [r.player, r]));
  const orderedPlayers = Array.from(
    new Set([...DEFAULT_MENS_ROSTER, ...state.records.map((r) => r.player)]),
  );

  const switchMode = (nextMode: "session" | "edit") => {
    setMode(nextMode);
    if (nextMode === "edit") {
      const prefilled: Record<string, string> = {};
      for (const name of orderedPlayers) {
        const cur = byName.get(name);
        prefilled[name] = cur && cur.opps > 0 ? `${cur.makes}/${cur.opps}` : "";
      }
      setInputs(prefilled);
    } else {
      setInputs({});
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const currentStandings = computeDrill345Standings(state.records);
    const currentRankMap = new Map(currentStandings.map((r) => [r.player, r.rank]));

    if (mode === "session") {
      const parsedEntries: Record<string, { makes: number; opps: number }> = {};
      for (const name of orderedPlayers) {
        const raw = (inputs[name] ?? "").trim();
        if (!raw) continue;
        const parsed = parseFractionInput(raw);
        if (!parsed) {
          return toast.error(`Invalid entry for ${name}: "${raw}". Use format like 2/3 or 3/3.`);
        }
        parsedEntries[name] = parsed;
      }

      if (Object.keys(parsedEntries).length === 0) {
        return toast.error("Enter at least one player's session result (e.g., 2/3 or 3/3).");
      }

      const prevSnapshot = state.records.map((r) => ({ ...r }));
      const updatedMap = new Map<string, Drill345PlayerRecord>();
      for (const r of state.records) {
        updatedMap.set(r.player, {
          ...r,
          prevRank: currentRankMap.get(r.player) ?? r.prevRank,
        });
      }

      for (const [name, add] of Object.entries(parsedEntries)) {
        const existing = updatedMap.get(name);
        if (existing) {
          updatedMap.set(name, {
            ...existing,
            makes: existing.makes + add.makes,
            opps: existing.opps + add.opps,
          });
        } else {
          updatedMap.set(name, {
            player: name,
            makes: add.makes,
            opps: add.opps,
            prevRank: null,
          });
        }
      }

      const nextState = {
        records: Array.from(updatedMap.values()),
        sessions: [
          {
            id: `s_${Date.now()}`,
            date: new Date().toISOString().slice(0, 10),
            entries: parsedEntries,
            prevSnapshot,
          },
          ...(state.sessions ?? []).slice(0, 19),
        ],
        updatedAt: new Date().toISOString(),
      };

      save.mutate(
        {
          state: nextState,
          notifyTitle: notifyTeam ? "3,4,5 Putting Tracker Updated" : undefined,
          notifyMessage: notifyTeam
            ? "Today's 3,4,5 drill results are live — check the new standings!"
            : undefined,
        },
        {
          onSuccess: () => {
            setInputs({});
            toast.success(
              `Added session for ${Object.keys(parsedEntries).length} player${
                Object.keys(parsedEntries).length === 1 ? "" : "s"
              }!`,
            );
          },
          onError: (err) => toast.error(errMsg(err, "Could not save 3,4,5 session")),
        },
      );
    } else {
      const nextRecords: Drill345PlayerRecord[] = [];
      for (const name of orderedPlayers) {
        const raw = (inputs[name] ?? "").trim();
        if (!raw) continue;
        const parsed = parseFractionInput(raw);
        if (!parsed) {
          return toast.error(`Invalid total for ${name}: "${raw}". Use format like 8/8 or 6/7.`);
        }
        nextRecords.push({
          player: name,
          makes: parsed.makes,
          opps: parsed.opps,
          prevRank: currentRankMap.get(name) ?? null,
        });
      }

      save.mutate(
        {
          state: {
            records: nextRecords,
            sessions: state.sessions ?? [],
            updatedAt: new Date().toISOString(),
          },
        },
        {
          onSuccess: () => {
            setMode("session");
            setInputs({});
            toast.success("Updated cumulative 3,4,5 totals!");
          },
          onError: (err) => toast.error(errMsg(err, "Could not update totals")),
        },
      );
    }
  };
  const handleUndoLastSession = () => {
    const lastSession = state.sessions?.[0];
    if (!lastSession) return;
    if (!window.confirm(`Undo session from ${prettyDate(lastSession.date)}?`)) return;
    save.mutate(
      {
        state: {
          records: lastSession.prevSnapshot,
          sessions: state.sessions.slice(1),
          updatedAt: new Date().toISOString(),
        },
      },
      {
        onSuccess: () => toast.success("Reverted last 3,4,5 practice session"),
        onError: (err) => toast.error(errMsg(err, "Could not undo session")),
      },
    );
  };

  return (
    <div className="argyle-corner space-y-4 rounded-2xl border bg-white p-6" data-testid="drill-345-admin">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-lg font-extrabold text-navy">3,4,5 Putting Drill Tracker</p>
          <p className="text-sm text-slate-ink">
            {isLoading ? "Loading…" : `${standings.length} players tracked`} · Updates TV &amp; Leaders immediately
          </p>
        </div>

        <div className="flex items-center gap-2">
          {state.sessions && state.sessions.length > 0 && mode === "session" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 text-xs font-bold text-lose"
              onClick={handleUndoLastSession}
            >
              <RotateCcw className="size-3.5" /> Undo Last
            </Button>
          )}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-ice-2 p-1">
            <button
              type="button"
              onClick={() => switchMode("session")}
              className={cn(
                "h-8 rounded-lg px-2.5 text-xs font-extrabold transition-colors",
                mode === "session" ? "bg-navy text-white" : "text-navy hover:bg-white",
              )}
            >
              + Add Session
            </button>
            <button
              type="button"
              onClick={() => switchMode("edit")}
              className={cn(
                "h-8 rounded-lg px-2.5 text-xs font-extrabold transition-colors",
                mode === "edit" ? "bg-navy text-white" : "text-navy hover:bg-white",
              )}
            >
              Edit Totals
            </button>
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-3 rounded-xl border border-dashed p-3">
        <p className="text-xs font-bold text-slate-ink">
          {mode === "session"
            ? "Enter today's makes/attempts (e.g., 2/3 or 3/3) — leaves blank players unchanged:"
            : "Edit each player's cumulative makes/opportunities directly:"}
        </p>

        <div className="grid gap-2 sm:grid-cols-2">
          {orderedPlayers.map((name) => {
            const cur = byName.get(name);
            return (
              <div
                key={name}
                className="flex items-center justify-between gap-2 rounded-xl border bg-ice px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-extrabold text-navy">{name}</p>
                  <p className="tnum text-[11px] font-semibold text-slate-ink">
                    Current: {cur && cur.opps > 0 ? `${cur.makes}/${cur.opps}` : "0/0"}
                  </p>
                </div>
                  <Input
                  type="text"
                  inputMode="text"
                  autoCapitalize="off"
                  autoCorrect="off"
                  value={inputs[name] ?? ""}
                  onChange={(e) => setInputs((prev) => ({ ...prev, [name]: e.target.value }))}
                  placeholder={mode === "session" ? "3/3" : "0/0"}
                  className="tnum h-10 w-20 bg-white text-center font-bold"
                />
              </div>
            );
          })}
        </div>

        {mode === "session" && (
          <label className="flex items-center gap-2 text-xs font-bold text-navy cursor-pointer">
            <input
              type="checkbox"
              checked={notifyTeam}
              onChange={(e) => setNotifyTeam(e.target.checked)}
              className="size-4 rounded border-slate-300"
            />
            Send push notification to Men&apos;s Team when saved
          </label>
        )}

        <Button
          type="submit"
          disabled={save.isPending}
          className="h-11 w-full rounded-xl bg-carolina font-extrabold text-white hover:bg-[#3a8bc2]"
        >
          {save.isPending
            ? "Saving…"
            : mode === "session"
            ? "Save Practice Session & Update Standings"
            : "Save Cumulative Totals"}
        </Button>
      </form>
    </div>
  );
}
