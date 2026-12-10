import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Archive, ArchiveRestore, Download, Lock, LogOut, Pencil, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api";
import { formatScore, getCoachPin, setCoachPin } from "@/lib/golf";
import {
  CATEGORIES, SCORING_TYPES, TEAMS,
  type Category, type Direction, type Drill, type DrillBase, type DrillUpdate, type OkOut, type PlayerCoach,
  type PlayerCreate, type PlayerUpdate, type ScoringType, type Team,
} from "@/lib/types";
import { PageHeading } from "@/components/golf/AppShell";
import { DirectionBadge, TeamBadge } from "@/components/golf/Badges";
import { PinInput } from "@/components/golf/PlayerPicker";

export default function Coach() {
  const [pin, setPin] = useState(getCoachPin());
  if (!pin) return <CoachLock onUnlock={(p) => { setCoachPin(p); setPin(p); }} />;
  return (
    <div>
      <PageHeading title="Coach Admin" sub="Drills, roster & data export">
        <Button
          variant="outline"
          data-testid="coach-lock-button"
          className="h-11 rounded-xl bg-white font-bold text-navy"
          onClick={() => { setCoachPin(null); setPin(""); }}
        >
          <LogOut className="size-4" /> Lock
        </Button>
      </PageHeading>
      <Tabs defaultValue="drills">
        <TabsList className="mb-4 grid h-12 w-full grid-cols-3 bg-ice-2">
          <TabsTrigger value="drills" data-testid="coach-tab-drills" className="h-10 font-bold data-[selected]:bg-carolina data-[selected]:text-white">Drills</TabsTrigger>
          <TabsTrigger value="roster" data-testid="coach-tab-roster" className="h-10 font-bold data-[selected]:bg-carolina data-[selected]:text-white">Roster</TabsTrigger>
          <TabsTrigger value="export" data-testid="coach-tab-export" className="h-10 font-bold data-[selected]:bg-carolina data-[selected]:text-white">Export</TabsTrigger>
        </TabsList>
        <TabsContent value="drills"><DrillAdmin pin={pin} /></TabsContent>
        <TabsContent value="roster"><RosterAdmin pin={pin} /></TabsContent>
        <TabsContent value="export"><ExportPanel pin={pin} /></TabsContent>
      </Tabs>
    </div>
  );
}

function CoachLock({ onUnlock }: { onUnlock: (p: string) => void }) {
  const [pin, setPin] = useState("");
  const check = useMutation({
    mutationFn: (p: string) => apiPost<OkOut>("/auth/coach", { pin: p }),
    onSuccess: (_r, p) => onUnlock(p),
    onError: () => toast.error("Incorrect Coach PIN"),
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
  name: "", category: "Putting", scoring_type: "proximity", direction: "lower", unit: "ft",
  instructions: "", benchmark: 10, max_points: null,
};

function DrillForm({ initial, onSave, saving, submitLabel }: {
  initial: DrillBase; onSave: (d: DrillBase) => void; saving: boolean; submitLabel: string;
}) {
  const [f, setF] = useState<DrillBase>(initial);
  const [bench, setBench] = useState(String(initial.benchmark));
  const [maxPts, setMaxPts] = useState(initial.max_points ? String(initial.max_points) : "");
  const set = <K extends keyof DrillBase>(k: K, v: DrillBase[K]) => setF((s) => ({ ...s, [k]: v }));

  return (
    <form
      className="space-y-3"
      data-testid="drill-form"
      onSubmit={(e) => {
        e.preventDefault();
        const b = parseFloat(bench);
        if (f.name.trim().length < 2) return toast.error("Drill name is required");
        if (Number.isNaN(b)) return toast.error("Benchmark must be a number");
        onSave({ ...f, name: f.name.trim(), benchmark: b, max_points: maxPts ? parseInt(maxPts) : null });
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
            <SelectTrigger data-testid="drill-category-select" className="h-12 w-full bg-white"><SelectValue>{(v) => String(v)}</SelectValue></SelectTrigger>
            <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="font-bold text-navy">Scoring Type</Label>
          <Select value={f.scoring_type} onValueChange={(v: string) => set("scoring_type", v as ScoringType)}>
            <SelectTrigger data-testid="drill-type-select" className="h-12 w-full bg-white"><SelectValue>{(v) => SCORING_TYPES[v as ScoringType]}</SelectValue></SelectTrigger>
            <SelectContent>{(Object.keys(SCORING_TYPES) as ScoringType[]).map((t) => <SelectItem key={t} value={t}>{SCORING_TYPES[t]}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label className="font-bold text-navy">Scoring Direction</Label>
        <div className="grid grid-cols-2 gap-2">
          {(["lower", "higher"] as Direction[]).map((d) => (
            <button
              key={d}
              type="button"
              data-testid={`drill-direction-${d}`}
              onClick={() => set("direction", d)}
              className={`h-12 rounded-xl border-2 text-sm font-extrabold transition-colors duration-150 ${f.direction === d ? "border-carolina bg-carolina text-white" : "border-hair bg-white text-navy"}`}
            >
              {d === "lower" ? "↓ Lower is Better" : "↑ Higher is Better"}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div className="space-y-1.5">
          <Label className="font-bold text-navy">Goal / Benchmark</Label>
          <Input data-testid="drill-benchmark-input" inputMode="decimal" value={bench} onChange={(e) => setBench(e.target.value)} className="h-12 bg-white" />
        </div>
        <div className="space-y-1.5">
          <Label className="font-bold text-navy">Unit</Label>
          <Input data-testid="drill-unit-input" value={f.unit} onChange={(e) => set("unit", e.target.value)} placeholder="ft, pts, sec" className="h-12 bg-white" />
        </div>
        <div className="space-y-1.5">
          <Label className="font-bold text-navy">Max Pts</Label>
          <Input data-testid="drill-maxpoints-input" inputMode="numeric" value={maxPts} onChange={(e) => setMaxPts(e.target.value.replace(/\D/g, ""))} placeholder="opt." className="h-12 bg-white" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label className="font-bold text-navy">Instructions</Label>
        <Textarea data-testid="drill-instructions-input" value={f.instructions} onChange={(e) => set("instructions", e.target.value)} className="min-h-20 bg-white" />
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
                <p className="text-xs text-slate-ink">{d.category} · {SCORING_TYPES[d.scoring_type]} · Goal {formatScore(d.benchmark, d.scoring_type, d.unit)}</p>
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
            data-testid={`roster-filter-${t === "all" ? "all" : t.startsWith("Men") ? "men" : "women"}`}
            onClick={() => setTeamFilter(t)}
            className={`h-10 rounded-full px-4 text-sm font-bold transition-colors duration-150 ${teamFilter === t ? "bg-navy text-white" : "border bg-white text-navy"}`}
          >
            {t === "all" ? `All (${roster.data?.length ?? 0})` : `${t} (${count(t)})`}
          </button>
        ))}
      </div>

      <div className="space-y-2" data-testid="roster-list">
        {players.map((p) => <RosterRow key={p.id} p={p} onUpdate={(body) => update.mutate({ id: p.id, body })} onRemove={() => {
          if (window.confirm(`Remove ${p.name} from the active roster? Their history stays in exports.`)) remove.mutate(p.id);
        }} />)}
      </div>
    </div>
  );
}

function RosterRow({ p, onUpdate, onRemove }: { p: PlayerCoach; onUpdate: (b: PlayerUpdate) => void; onRemove: () => void }) {
  const [pin, setPin] = useState(p.pin);
  return (
    <div data-testid={`roster-row-${p.id}`} className="flex flex-wrap items-center gap-2 rounded-xl border bg-white p-3">
      <div className="min-w-40 flex-1">
        <p className="font-bold text-navy">{p.name}</p>
        <TeamBadge team={p.team} />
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
        onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
        className="tnum h-10 w-20 bg-white text-center font-bold"
      />
      <Button size="sm" variant="outline" className="h-10" data-testid={`roster-pin-save-${p.id}`} disabled={pin === p.pin || pin.length !== 4} onClick={() => onUpdate({ pin })}>
        Set PIN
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
      <a
        href={`/api/coach/export.csv?coach_pin=${encodeURIComponent(pin)}`}
        download="carolina-golf-practice-data.csv"
        data-testid="export-csv-button"
        className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-carolina px-6 text-lg font-extrabold text-white transition-colors duration-150 hover:bg-[#3a8bc2] sm:w-auto"
      >
        <Download className="size-5" /> Export All Data (CSV)
      </a>
    </div>
  );
}
