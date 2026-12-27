import React, { useState, useMemo } from "react";
import {
  type ScrambleLie,
  getExpectedStrokesARG,
  calculateArgStrokesGained,
} from "@/lib/golf";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { RefreshCw, CheckCircle2, Flag } from "lucide-react";

export type PinSide = "Green to Work With" | "Short-Sided";
export type LandingSurface = "green" | ScrambleLie;

export interface ScrambleHoleRecord {
  hole: number;
  startYards: number;
  startLie: ScrambleLie;
  pinSide: PinSide;
  argShots: number;
  leaveFeet: number;
  argSG: number;
  puttSG: number;
  totalStrokes: number;
  saved: boolean;
}

interface ScrambleSimTrackerProps {
  onOpenPuttModal: (params: {
    distanceFeet: number;
    onSavePutt: (result: {
      made: boolean;
      sg: number;
      leaveFeet?: number;
    }) => void;
  }) => void;
  onCompleteRound: (summary: {
    totalSG: number;
    argSG: number;
    puttSG: number;
    saves: number;
    holes: number;
    records: ScrambleHoleRecord[];
  }) => void;
}

const LIES: ScrambleLie[] = ["fairway", "rough", "sand"];

function rollScenario(lieFilter: ScrambleLie | "all") {
  const yards = Math.floor(Math.random() * (40 - 7 + 1)) + 7;
  const lie =
    lieFilter === "all"
      ? LIES[Math.floor(Math.random() * LIES.length)]
      : lieFilter;
  const pinSide: PinSide =
    Math.random() < 0.25 ? "Short-Sided" : "Green to Work With";
  return { yards, lie, pinSide };
}

export const ScrambleSimTracker: React.FC<ScrambleSimTrackerProps> = ({
  onOpenPuttModal,
  onCompleteRound,
}) => {
  const [totalHoles, setTotalHoles] = useState<9 | 18>(9);
  const [lieFilter, setLieFilter] = useState<ScrambleLie | "all">("all");
  const [scenario, setScenario] = useState(() => rollScenario("all"));

  const [currentYards, setCurrentYards] = useState<number>(scenario.yards);
  const [currentLie, setCurrentLie] = useState<ScrambleLie>(scenario.lie);
  const [holeArgSG, setHoleArgSG] = useState<number>(0);
  const [holeArgShots, setHoleArgShots] = useState<number>(0);

  const [landingSurface, setLandingSurface] = useState<LandingSurface>("green");
  const [leaveFeet, setLeaveFeet] = useState<number>(6);
  const [leaveInput, setLeaveInput] = useState<string>("6");
  const [nextYards, setNextYards] = useState<number>(10);
  const [nextYardsInput, setNextYardsInput] = useState<string>("10");

  const [records, setRecords] = useState<ScrambleHoleRecord[]>([]);

  const currentHole = records.length + 1;
  const isComplete = records.length >= totalHoles;
  const updateLeave = (ft: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(ft)));
    setLeaveFeet(clamped);
    setLeaveInput(String(clamped));
  };

  const updateNextYards = (yds: number) => {
    const clamped = Math.max(1, Math.min(40, Math.round(yds)));
    setNextYards(clamped);
    setNextYardsInput(String(clamped));
  };

  const startNextHole = (filter: ScrambleLie | "all" = lieFilter) => {
    const next = rollScenario(filter);
    setScenario(next);
    setCurrentYards(next.yards);
    setCurrentLie(next.lie);
    setHoleArgSG(0);
    setHoleArgShots(0);
    setLandingSurface("green");
    updateLeave(6);
  };

  const stats = useMemo(() => {
    const argSG = records.reduce((sum, r) => sum + r.argSG, 0) + holeArgSG;
    const puttSG = records.reduce((sum, r) => sum + r.puttSG, 0);
    const totalSG = argSG + puttSG;
    const saves = records.filter((r) => r.saved).length;
    const avgProx =
      records.length > 0
        ? records.reduce((sum, r) => sum + r.leaveFeet, 0) / records.length
        : 0;
    return {
      argSG: Number(argSG.toFixed(2)),
      puttSG: Number(puttSG.toFixed(2)),
      totalSG: Number(totalSG.toFixed(2)),
      saves,
      avgProx: Number(avgProx.toFixed(1)),
    };
  }, [records, holeArgSG]);

  const startExpected = getExpectedStrokesARG(currentYards, currentLie);
  const previewArgSG = calculateArgStrokesGained(
    currentYards,
    currentLie,
    leaveFeet,
    landingSurface,
    nextYards
  );

  const handleReroll = () => {
    startNextHole(lieFilter);
  };

  const handleLogShot = () => {
    const shotArgSG = calculateArgStrokesGained(
      currentYards,
      currentLie,
      leaveFeet,
      landingSurface,
      nextYards
    );
    const updatedHoleArgSG = Number((holeArgSG + shotArgSG).toFixed(3));
    const updatedHoleArgShots = holeArgShots + 1;

    if (landingSurface !== "green") {
      setHoleArgSG(updatedHoleArgSG);
      setHoleArgShots(updatedHoleArgShots);
      setCurrentYards(nextYards);
      setCurrentLie(landingSurface);
      setLandingSurface("green");
      updateLeave(6);
      return;
    }

    if (leaveFeet === 0) {
      const nextRecords: ScrambleHoleRecord[] = [
        ...records,
        {
          hole: currentHole,
          startYards: scenario.yards,
          startLie: scenario.lie,
          pinSide: scenario.pinSide,
          argShots: updatedHoleArgShots,
          leaveFeet: 0,
          argSG: updatedHoleArgSG,
          puttSG: 0,
          totalStrokes: updatedHoleArgShots,
          saved: updatedHoleArgShots === 1,
        },
      ];
      setRecords(nextRecords);
      if (nextRecords.length < totalHoles) {
        startNextHole(lieFilter);
      } else {
        setHoleArgSG(0);
      }
      return;
    }

    onOpenPuttModal({
      distanceFeet: leaveFeet,
      onSavePutt: ({ made, sg }) => {
        const totalStrokes = updatedHoleArgShots + (made ? 1 : 2);
        const saved = totalStrokes <= 2;
        const nextRecords: ScrambleHoleRecord[] = [
          ...records,
          {
            hole: currentHole,
            startYards: scenario.yards,
            startLie: scenario.lie,
            pinSide: scenario.pinSide,
            argShots: updatedHoleArgShots,
            leaveFeet,
            argSG: updatedHoleArgSG,
            puttSG: sg,
            totalStrokes,
            saved,
          },
        ];
        setRecords(nextRecords);
        if (nextRecords.length < totalHoles) {
          startNextHole(lieFilter);
        } else {
          setHoleArgSG(0);
        }
      },
    });
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {([9, 18] as const).map((h) => (
            <Button
              key={h}
              type="button"
              size="sm"
              variant={totalHoles === h ? "default" : "outline"}
              disabled={records.length > 0 || holeArgShots > 0}
              onClick={() => setTotalHoles(h)}
            >
              {h}H
            </Button>
          ))}
        </div>

        <div className="flex gap-1">
          {(["all", "fairway", "rough", "sand"] as const).map((l) => (
            <Button
              key={l}
              type="button"
              size="sm"
              variant={lieFilter === l ? "secondary" : "ghost"}
              className="capitalize text-xs px-2.5"
              onClick={() => {
                setLieFilter(l);
                if (records.length === 0 && holeArgShots === 0) {
                  startNextHole(l);
                }
              }}
            >
              {l}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2 rounded-lg border bg-muted/40 p-2.5 text-center">
        <div>
          <div className="text-[11px] text-muted-foreground">Total SG</div>
          <div
            className={`text-sm font-bold ${
              stats.totalSG >= 0 ? "text-emerald-600" : "text-rose-600"
            }`}
          >
            {stats.totalSG >= 0 ? `+${stats.totalSG}` : stats.totalSG}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-muted-foreground">Short Game</div>
          <div className="text-sm font-semibold">
            {stats.argSG >= 0 ? `+${stats.argSG}` : stats.argSG}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-muted-foreground">Putting</div>
          <div className="text-sm font-semibold">
            {stats.puttSG >= 0 ? `+${stats.puttSG}` : stats.puttSG}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-muted-foreground">Up & Down</div>
          <div className="text-sm font-semibold">
            {stats.saves}/{records.length}
          </div>
        </div>
      </div>

      {!isComplete ? (
        <div className="rounded-xl border p-4 space-y-4 bg-card">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="outline">
                Hole {currentHole} of {totalHoles}
                {holeArgShots > 0 ? ` · Shot ${holeArgShots + 1}` : ""}
              </Badge>
              <Badge className="capitalize">{currentLie}</Badge>
              <Badge
                variant="outline"
                className={
                  scenario.pinSide === "Short-Sided"
                    ? "border-amber-500/50 bg-amber-500/10 text-amber-700 font-semibold"
                    : "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 font-semibold"
                }
              >
                {scenario.pinSide}
              </Badge>
            </div>
            {holeArgShots === 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleReroll}
                className="h-7 px-2 text-xs shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5 mr-1" /> Re-roll
              </Button>
            )}
          </div>

          <div className="text-center py-2">
            <div className="text-4xl font-extrabold tracking-tight whitespace-nowrap">
              {currentYards} yds
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              Expected Strokes: {startExpected.toFixed(3)}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-muted-foreground">
              Where did the shot end up?
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {(["green", "fairway", "rough", "sand"] as const).map((surf) => (
                <Button
                  key={surf}
                  type="button"
                  size="sm"
                  variant={landingSurface === surf ? "default" : "outline"}
                  className="capitalize text-xs"
                  onClick={() => {
                    setLandingSurface(surf);
                    if (surf !== "green") {
                      updateNextYards(Math.max(1, Math.min(currentYards, 10)));
                    }
                  }}
                >
                  {surf}
                </Button>
              ))}
            </div>
          </div>
          {landingSurface === "green" ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="font-medium">Putt Distance (Leave)</span>
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100}
                    value={leaveInput}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setLeaveInput(raw);
                      if (raw === "") {
                        setLeaveFeet(0);
                        return;
                      }
                      const parsed = Number(raw);
                      if (!Number.isNaN(parsed)) {
                        setLeaveFeet(Math.max(0, Math.min(100, Math.round(parsed))));
                      }
                    }}
                    onBlur={() => updateLeave(leaveFeet)}
                    className="h-8 w-16 text-center font-bold px-1.5"
                  />
                  <span className="text-xs font-semibold text-muted-foreground">
                    {leaveFeet === 0 ? "ft (Holed!)" : "ft"}
                  </span>
                </div>
              </div>

              <input
                type="range"
                min={0}
                max={40}
                step={1}
                value={Math.min(40, leaveFeet)}
                onChange={(e) => updateLeave(Number(e.target.value))}
                className="w-full accent-primary"
              />

              <div className="grid grid-cols-6 gap-1.5 pt-0.5">
                {[0, 2, 4, 6, 12, 25].map((ft) => (
                  <Button
                    key={ft}
                    type="button"
                    size="sm"
                    variant={leaveFeet === ft ? "default" : "outline"}
                    className="text-xs px-1"
                    onClick={() => updateLeave(ft)}
                  >
                    {ft === 0 ? "Hole" : `${ft}ft`}
                  </Button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="font-medium capitalize">
                  Remaining Yards ({landingSurface})
                </span>
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={40}
                    value={nextYardsInput}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setNextYardsInput(raw);
                      const parsed = Number(raw);
                      if (!Number.isNaN(parsed) && parsed > 0) {
                        setNextYards(Math.max(1, Math.min(40, Math.round(parsed))));
                      }
                    }}
                    onBlur={() => updateNextYards(nextYards)}
                    className="h-8 w-16 text-center font-bold px-1.5"
                  />
                  <span className="text-xs font-semibold text-muted-foreground">
                    yds
                  </span>
                </div>
              </div>
              <input
                type="range"
                min={1}
                max={40}
                step={1}
                value={nextYards}
                onChange={(e) => updateNextYards(Number(e.target.value))}
                className="w-full accent-primary"
              />
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t">
            <div className="text-xs">
              Shot SG:{" "}
              <span
                className={`font-bold ${
                  previewArgSG >= 0 ? "text-emerald-600" : "text-rose-600"
                }`}
              >
                {previewArgSG >= 0 ? `+${previewArgSG}` : previewArgSG}
              </span>
            </div>

            <Button type="button" onClick={handleLogShot}>
              <Flag className="w-4 h-4 mr-1.5" />
              {landingSurface !== "green"
                ? `Log Shot → Next (${landingSurface})`
                : leaveFeet === 0
                ? "Log Hole-Out"
                : "Log Chip & Putt"}
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border p-4 space-y-3 bg-card text-center">
          <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
          <div className="font-bold text-lg">
            {totalHoles}-Hole Scramble Complete!
          </div>
          <div className="text-sm text-muted-foreground">
            Short Game:{" "}
            <span className="font-semibold">
              {stats.argSG >= 0 ? `+${stats.argSG}` : stats.argSG}
            </span>{" "}
            + Putting:{" "}
            <span className="font-semibold">
              {stats.puttSG >= 0 ? `+${stats.puttSG}` : stats.puttSG}
            </span>
          </div>
          <div className="text-xs text-muted-foreground">
            Saved {stats.saves}/{totalHoles} • Avg Green Leave: {stats.avgProx} ft
          </div>
          <Button
            type="button"
            className="w-full"
            onClick={() =>
              onCompleteRound({
                ...stats,
                holes: totalHoles,
                records,
              })
            }
          >
            Submit Combined Score (
            {stats.totalSG >= 0 ? `+${stats.totalSG}` : stats.totalSG} SG)
          </Button>
        </div>
      )}
    </div>
  );
};
