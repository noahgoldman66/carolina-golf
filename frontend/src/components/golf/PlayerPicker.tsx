import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import { teamSlug } from "@/lib/golf";
import { TEAMS, type Player, type Team } from "@/lib/types";
import { Avatar, TeamBadge } from "./Badges";

export function usePlayers() {
  return useQuery({ queryKey: ["players"], queryFn: () => apiGet<Player[]>("/players") });
}

/** Searchable player list with team filter chips. */
export function PlayerPicker({ value, onChange }: { value: string; onChange: (p: Player) => void }) {
  const { data: players = [], isLoading } = usePlayers();
  const [q, setQ] = useState("");
  const [team, setTeam] = useState<Team | "all">("all");
  const filtered = useMemo(
    () =>
      players.filter(
        (p) => (team === "all" || p.team === team) && p.name.toLowerCase().includes(q.trim().toLowerCase()),
      ),
    [players, q, team],
  );

  return (
    <div className="space-y-2" data-testid="player-picker">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-ink" />
        <Input
          data-testid="player-search-input"
          placeholder="Search your name…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="h-12 bg-white pl-9 text-base"
        />
      </div>
      <div className="flex gap-1.5">
        {(["all", ...TEAMS] as const).map((t) => (
          <button
            key={t}
            type="button"
            data-testid={`player-team-filter-${t === "all" ? "all" : teamSlug(t)}`}
            onClick={() => setTeam(t)}
            className={cn(
              "h-9 rounded-full px-3 text-xs font-semibold transition-colors duration-150",
              team === t ? "bg-navy text-white" : "bg-ice-2 text-navy hover:bg-hair",
            )}
          >
            {t === "all" ? "All" : t}
          </button>
        ))}
      </div>
      <div className="max-h-56 overflow-y-auto rounded-xl border bg-white">
        {isLoading && <p className="p-3 text-sm text-slate-ink">Loading roster…</p>}
        {!isLoading && filtered.length === 0 && <p className="p-3 text-sm text-slate-ink">No players found.</p>}
        {filtered.map((p) => (
          <button
            key={p.id}
            type="button"
            data-testid={`player-option-${p.id}`}
            onClick={() => onChange(p)}
            className={cn(
              "flex w-full items-center gap-3 border-b px-3 py-2.5 text-left transition-colors duration-150 last:border-b-0",
              value === p.id ? "bg-[#EBF4FA]" : "hover:bg-ice",
            )}
          >
            <Avatar name={p.name} photo={p.photo_url} className="size-8 text-xs" />
            <span className="flex-1 text-sm font-semibold text-navy">{p.name}</span>
            <TeamBadge team={p.team} />
            {value === p.id && <Check className="size-4 text-carolina" strokeWidth={3} />}
          </button>
        ))}
      </div>
    </div>
  );
}

export function PinInput({ value, onChange, testId = "pin-input" }: { value: string; onChange: (v: string) => void; testId?: string }) {
  return (
    <Input
      data-testid={testId}
      type="password"
      inputMode="numeric"
      autoComplete="off"
      maxLength={4}
      placeholder="••••"
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 4))}
      className="tnum h-14 bg-white text-center text-2xl font-bold tracking-[0.6em]"
    />
  );
}
