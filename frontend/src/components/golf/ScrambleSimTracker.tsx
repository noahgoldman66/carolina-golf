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

export interface ScrambleHoleRecord {
  hole: number;
  yards: number;
  lie: ScrambleLie;
  pinSide: PinSide;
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
  const yards = Math.floor(Math.random() * (40 - 10 + 1)) + 10;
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
  const [leaveFeet, setLeaveFeet] = useState<number>(6);
  const [leaveInput, setLeaveInput] = useState<string>("6");
  const [records, setRecords] = useState<ScrambleHoleRecord[]>([]);

  const currentHole = records.length + 1;
  const isComplete = records.length >= totalHoles;

  const updateLeave = (ft: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(ft)));
    setLeaveFeet(clamped);
    setLeaveInput(String(clamped));
  };

  const stats = useMemo(() => {
    const argSG = records.reduce((sum, r) => sum + r.argSG, 0);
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
  }, [records]);

  const startExpected = getExpectedStrokesARG(scenario.yards, scenario.lie);
  const previewArgSG = calculateArgStrokesGained(
    scenario.yards,
    scenario.lie,
    leaveFeet
  );

  const handleReroll = () => {
    setScenario(rollScenario(lieFilter));
  };

  const handleLogChip = () => {
    const argSG = calculateArgStrokesGained(
      scenario.yards,
      scenario.lie,
      leaveFeet
    );

    if (leaveFeet === 0) {
      const nextRecords: ScrambleHoleRecord[] = [
        ...records,
        {
          hole: currentHole,
          yards: scenario.yards,
          lie: scenario.lie,
          pinSide: scenario.pinSide,
          leaveFeet: 0,
          argSG,
          puttSG: 0,
          totalStrokes: 1,
          saved: true,
        },
      ];
      setRecords(nextRecords);
      if (nextRecords.length < totalHoles) {
        setScenario(rollScenario(lieFilter));
        updateLeave(6);
      }
      return;
    }

    onOpenPuttModal({
      distanceFeet: leaveFeet,
      onSavePutt: ({ made, sg }) => {
        const totalStrokes = made ? 2 : 3;
        const nextRecords: ScrambleHoleRecord[] = [
          ...records,
          {
            hole: currentHole,
            yards: scenario.yards,
            lie: scenario.lie,
            pinSide: scenario.pinSide,
            leaveFeet,
            argSG,
            puttSG: sg,
            totalStrokes,
            saved: made,
          },
        ];
        setRecords(nextRecords);
        if (nextRecords.length < totalHoles) {
          setScenario(rollScenario(lieFilter));
          updateLeave(6);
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
              disabled={records.length > 0}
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
                if (records.length === 0) setScenario(rollScenario(l));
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
          <div className="text-[11px] text-muted-foreground">ARG SG</div>
          <div className="text-sm font-semibold">
            {stats.argSG >= 0 ? `+${stats.argSG}` : stats.argSG}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-muted-foreground">Putt SG</div>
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
              </Badge>
              <Badge className="capitalize">{scenario.lie}</Badge>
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
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleReroll}
              className="h-7 px-2 text-xs shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5 mr-1" /> Re-roll
            </Button>
          </div>

          <div className="text-center py-2">
            <div className="text-4xl font-extrabold tracking-tight whitespace-nowrap">
              {scenario.yards} yds
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              Expected Strokes: {startExpected.toFixed(3)}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="font-medium">Chip Proximity (Leave)</span>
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

          <div className="flex items-center justify-between pt-2 border-t">
            <div className="text-xs">
              Chip SG:{" "}
              <span
                className={`font-bold ${
                  previewArgSG >= 0 ? "text-emerald-600" : "text-rose-600"
                }`}
              >
                {previewArgSG >= 0 ? `+${previewArgSG}` : previewArgSG}
              </span>
            </div>

            <Button type="button" onClick={handleLogChip}>
              <Flag className="w-4 h-4 mr-1.5" />
              {leaveFeet === 0 ? "Log Hole-Out" : "Log Chip & Putt"}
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
            Saved {stats.saves}/{totalHoles} • Avg Proximity: {stats.avgProx} ft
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
            Submit Score ({stats.totalSG >= 0 ? `+${stats.totalSG}` : stats.totalSG} SG)
          </Button>
        </div>
      )}
    </div>
  );
};
