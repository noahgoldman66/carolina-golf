import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { parseUpgameCsv } from '@/lib/toughBoard';
import {
  DEFAULT_MENS_ROSTER,
  useQualifyingState,
  useSaveQualifyingState,
  type QualifyingRound,
} from '@/lib/qualifying';
import {
  POWER_ROUNDS_KEY,
  usePowerRounds,
  useSavePowerRounds,
  type PowerRound,
} from '@/lib/powerRankings';

interface EditableRow {
  playerId: string;
  playerName: string;
  team: 'Men' | 'Women';
  scramble_pct: string;
  sg_sand: string;
  putt_3_6_pct: string;
  three_putt_pct: string;
  gir_pct: string;
  gas_pedal_manual: string;
  bounce_back_made: string;
  bounce_back_opps: string;
}

const DEFAULT_PARS: number[] = '3,4,3,4,4,3,4,5,4,4,4,5,4,3,5,4,3,4'
  .split(',')
  .map(Number);

const EDIT_FIELDS: {
  key: keyof Omit<EditableRow, 'playerId' | 'playerName' | 'team'>;
  label: string;
  placeholder: string;
}[] = [
  { key: 'scramble_pct', label: 'Scramble %', placeholder: '55.0' },
  { key: 'sg_sand', label: 'SG Sand', placeholder: '+0.02' },
  { key: 'putt_3_6_pct', label: '3–6 ft %', placeholder: '85.0' },
  { key: 'three_putt_pct', label: '3-Putt %', placeholder: '4.1' },
  { key: 'gir_pct', label: 'GIR %', placeholder: '74.0' },
  { key: 'gas_pedal_manual', label: 'Gas Base', placeholder: '-12' },
  { key: 'bounce_back_made', label: 'BB Made', placeholder: '11' },
  { key: 'bounce_back_opps', label: 'BB Opps', placeholder: '48' },
];

export const ToughBoardAdminSync: React.FC<{ pin?: string; season?: string }> = ({
  pin = '',
  season = '2026-27',
}) => {
  const qc = useQueryClient();
  const { qualifying } = useQualifyingState();
  const saveQualifying = useSaveQualifyingState();
  const { rounds: loadedPowerRounds } = usePowerRounds();
  const savePowerRounds = useSavePowerRounds(pin);

  const [rows, setRows] = useState<EditableRow[]>([]);
  const [status, setStatus] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  // Qualifying 18-hole manual entry state
  const [qualRoundLabel, setQualRoundLabel] = useState<string>('Round 1');
  const [qualDate, setQualDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [qualPlayer, setQualPlayer] = useState<string>(DEFAULT_MENS_ROSTER[0]);
  const [qualPars, setQualPars] = useState<string[]>(DEFAULT_PARS.map(String));
  const [qualScores, setQualScores] = useState<string[]>(Array(18).fill(''));
  const [savingRound, setSavingRound] = useState<boolean>(false);
  const [notifying, setNotifying] = useState<boolean>(false);
  const [scanningImg, setScanningImg] = useState<boolean>(false);
  const [recentCards, setRecentCards] = useState<any[]>([]);
const [showRecent, setShowRecent] = useState<boolean>(false);


  const totalPar = qualPars.reduce((sum, val) => sum + (parseInt(val, 10) || 0), 0);
  const enteredScoresCount = qualScores.filter((v) => v.trim() !== '' && !Number.isNaN(Number(v))).length;
  const totalScore = qualScores.reduce((sum, val) => sum + (parseInt(val, 10) || 0), 0);
  const scoreToPar = totalScore - totalPar;
  const scoreToParStr =
    enteredScoresCount === 0
      ? ''
      : scoreToPar === 0
      ? ' (E)'
      : scoreToPar > 0
      ? ` (+${scoreToPar})`
      : ` (${scoreToPar})`;

  const toStr = (val: number | null | undefined) =>
    val === null || val === undefined ? '' : String(val);
  const toNum = (val: string) => {
    const cleaned = val.replace(/[%+]/g, '').trim();
    if (!cleaned) return null;
    const n = parseFloat(cleaned);
    return Number.isNaN(n) ? null : n;
  };

  const loadRosterStats = async () => {
    const sb = supabase;
    if (!sb) return;

    const [{ data: players }, { data: statsData }] = await Promise.all([
      sb.from('players').select('id, name, team'),
      sb.from('tough_board_stats').select('*').eq('season', season),
    ]);

    const statsByName = new Map<string, any>();
    (statsData || []).forEach((s: any) => statsByName.set(s.player_name.toLowerCase(), s));

    const playerByName = new Map<string, any>();
    (players || []).forEach((p: any) => playerByName.set(p.name.toLowerCase(), p));

    const allNames = new Set<string>([
      ...DEFAULT_MENS_ROSTER,
      ...(statsData || []).map((s: any) => s.player_name),
    ]);

    const merged: EditableRow[] = Array.from(allNames).map((name) => {
      const dbPlayer = playerByName.get(name.toLowerCase());
      const existing = statsByName.get(name.toLowerCase());
      return {
        playerId: existing?.player_id || dbPlayer?.id || crypto.randomUUID(),
        playerName: name,
        team: existing?.team || dbPlayer?.team || 'Men',
        scramble_pct: toStr(existing?.scramble_pct),
        sg_sand: toStr(existing?.sg_sand),
        putt_3_6_pct: toStr(existing?.putt_3_6_pct),
        three_putt_pct: toStr(existing?.three_putt_pct),
        gir_pct: toStr(existing?.gir_pct),
        gas_pedal_manual: toStr(existing?.gas_pedal_manual),
        bounce_back_made: toStr(existing?.bounce_back_made),
        bounce_back_opps: toStr(existing?.bounce_back_opps),
      };
    });

    setRows(merged);
    const { data: cards } = await sb
  .from('tough_board_scorecards')
  .select('id, player_id, round_type, round_date, scores, created_at')
  .eq('season', season)
  .order('created_at', { ascending: false })
  .limit(25);
setRecentCards(cards || []);
  };

  useEffect(() => {
    loadRosterStats();
  }, [season]);
  const handleCellChange = (
    idx: number,
    field: keyof Omit<EditableRow, 'playerId' | 'playerName' | 'team'>,
    value: string
  ) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  };

  const handleSaveAll = async () => {
    const sb = supabase;
    if (!sb) return;

    setSaving(true);
    setStatus('');

    const payload = rows.map((r) => ({
      player_id: r.playerId,
      player_name: r.playerName,
      team: r.team,
      season,
      scramble_pct: toNum(r.scramble_pct),
      sg_sand: toNum(r.sg_sand),
      putt_3_6_pct: toNum(r.putt_3_6_pct),
      three_putt_pct: toNum(r.three_putt_pct),
      gir_pct: toNum(r.gir_pct),
      gas_pedal_manual: toNum(r.gas_pedal_manual),
      bounce_back_made: toNum(r.bounce_back_made) ?? 0,
      bounce_back_opps: toNum(r.bounce_back_opps) ?? 0,
      updated_at: new Date().toISOString(),
    }));

    const { error } = await sb
      .from('tough_board_stats')
      .upsert(payload, { onConflict: 'player_id,season' });

    setSaving(false);
    setStatus(error ? `Error saving: ${error.message}` : `Saved Tough Board stats for ${rows.length} players!`);
  };

  const getLatestPowerRounds = (): PowerRound[] => {
    const cached = qc.getQueryData<PowerRound[]>(POWER_ROUNDS_KEY);
    return cached && cached.length > 0 ? cached : loadedPowerRounds;
  };

  const handleSaveQualifyingRound = async () => {
    const sb = supabase;
    if (!sb) return;

    const pars = qualPars.map(Number);
    const scores = qualScores.map(Number);
    if (pars.some((n) => !n || n < 3 || n > 6) || scores.some((n) => !n || n < 1 || n > 15)) {
      setStatus('Please enter valid par and score values for all 18 holes.');
      return;
    }

    const match = rows.find((r) => r.playerName === qualPlayer);
    if (!match) return;

    setSavingRound(true);

    // 1. Save 18-hole scorecard for Tough Board (Gas Pedal & Bounce Back %)
    const { error } = await sb.from('tough_board_scorecards').insert({
      player_id: match.playerId,
      season,
      round_type: 'Qualifying',
      pars,
      scores,
    });

    if (error) {
      setSavingRound(false);
      setStatus(`Error saving round: ${error.message}`);
      return;
    }

    // 2. Merge 18-hole total into Qualifying Leaderboard (grouped by Round Label)
    const label = qualRoundLabel.trim() || `Round ${qualifying.rounds.length + 1}`;
    const existingQualRound = qualifying.rounds.find(
      (r) => r.label.toLowerCase() === label.toLowerCase()
    );
    const roundId = existingQualRound?.id ?? `q_${Date.now()}`;
    const updatedScores = {
      ...(existingQualRound?.scores || {}),
      [qualPlayer]: totalScore,
    };

    const updatedQualRound: QualifyingRound = {
      id: roundId,
      label,
      date: qualDate,
      scores: updatedScores,
    };

    const nextQualRounds = existingQualRound
      ? qualifying.rounds.map((r) => (r.id === roundId ? updatedQualRound : r))
      : [...qualifying.rounds, updatedQualRound];

    saveQualifying.mutate({
      title: qualifying.title,
      rounds: nextQualRounds,
    });

    // 3. Silently sync to Power Rankings (no notification sent yet)
    if (pin && Object.keys(updatedScores).length >= 2) {
      const currentPower = getLatestPowerRounds();
      const powerEntry: PowerRound = {
        id: roundId,
        name: `${qualifying.title} · ${label}`,
        date: qualDate,
        type: 'Qualifying',
        scores: updatedScores,
      };
      const existsInPower = currentPower.some((r) => r.id === roundId);
      const nextPower = existsInPower
        ? currentPower.map((r) => (r.id === roundId ? powerEntry : r))
        : [...currentPower, powerEntry];

      savePowerRounds.mutate({ rounds: nextPower });
    }

    setSavingRound(false);
    setQualScores(Array(18).fill(''));
    const countInRound = Object.keys(updatedScores).length;
    setStatus(
      `Saved ${qualPlayer} (${totalScore}) to Tough Board, Qualifying & Power Rankings (${countInRound} player${
        countInRound === 1 ? '' : 's'
      } in ${label}). Click "Notify Team" when finished!`
    );
  };
const handleDeleteScorecard = async (cardId: string, label: string) => {
  const sb = supabase;
  if (!sb || !window.confirm(`Delete scorecard for ${label}?`)) return;
  const { error } = await sb.from('tough_board_scorecards').delete().eq('id', cardId);
  if (!error) {
    setRecentCards((prev) => prev.filter((c) => c.id !== cardId));
    setStatus(`Deleted scorecard for ${label}.`);
  }
};
  const handleNotifyTeam = () => {
    if (!pin) {
      setStatus('Coach PIN missing — please re-unlock Coach Admin.');
      return;
    }
    const label = qualRoundLabel.trim() || 'Qualifying';
    const currentPower = getLatestPowerRounds();
    setNotifying(true);

    savePowerRounds.mutate(
      {
        rounds: currentPower,
        notifyTitle: `${qualifying.title} (${label})`,
        notifyMessage: `${label} scores posted — Tough Board, Qualifying & Power Rankings updated!`,
      },
      {
        onSuccess: () => {
          setNotifying(false);
          setStatus(`Notification sent to the team for ${qualifying.title} (${label})!`);
        },
        onError: () => {
          setNotifying(false);
          setStatus('Could not send push notification.');
        },
      }
    );
  };

  const handleClippdScreenshot = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const sb = supabase;
    if (!file || !sb) return;

    setScanningImg(true);
    setStatus('Scanning Clippd scorecard screenshot...');

    try {
      const reader = new FileReader();
      const base64: string = await new Promise((resolve, reject) => {
        reader.onload = () => {
          const result = String(reader.result || '');
          resolve(result.split(',')[1] || '');
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

            const { data, error } = await sb.functions.invoke('parse-clippd-scorecard', {
        body: { imageBase64: base64, mimeType: file.type },
      });

      if (error) {
        throw new Error(error.message);
      }
      if (data?.error) {
        throw new Error(data.error);
      }
      if (!data?.pars || !Array.isArray(data?.players)) {
        throw new Error('Could not find 18-hole scores in screenshot');
      }

      let savedCount = 0;
      for (const p of data.players) {
        if (!Array.isArray(p.scores) || p.scores.length < 18) continue;
        const match = rows.find((r) =>
          r.playerName.toLowerCase().includes(String(p.name).toLowerCase())
        );
        if (!match) continue;

        await sb.from('tough_board_scorecards').insert({
          player_id: match.playerId,
          season,
          round_type: 'Tournament',
          pars: data.pars.slice(0, 18).map(Number),
          scores: p.scores.slice(0, 18).map(Number),
        });
        savedCount++;
      }

      setStatus(
        savedCount > 0
          ? `Imported ${savedCount} tournament scorecard(s) from Clippd screenshot!`
          : 'Screenshot read, but no matching player names were found on the roster.'
      );
    } catch (err: any) {
      setStatus(`Screenshot error: ${err.message}`);
    } finally {
      setScanningImg(false);
    }
  };

  const handleUpgameUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const text = await file.text();
    const parsedRows = parseUpgameCsv(text);
    if (parsedRows.length === 0) {
      setStatus('Could not find player rows in CSV.');
      return;
    }

    setRows((prev) =>
      prev.map((row) => {
        const match = parsedRows.find(
          (p) => p.playerName.toLowerCase() === row.playerName.toLowerCase()
        );
        if (!match) return row;
        return {
          ...row,
          scramble_pct: match.scramble_pct !== null ? String(match.scramble_pct) : row.scramble_pct,
          sg_sand: match.sg_sand !== null ? String(match.sg_sand) : row.sg_sand,
          putt_3_6_pct: match.putt_3_6_pct !== null ? String(match.putt_3_6_pct) : row.putt_3_6_pct,
          three_putt_pct:
            match.three_putt_pct !== null ? String(match.three_putt_pct) : row.three_putt_pct,
          gir_pct: match.gir_pct !== null ? String(match.gir_pct) : row.gir_pct,
        };
      })
    );

    setStatus(`Loaded Upgame CSV (${parsedRows.length} players). Click "Save All Changes" to publish.`);
  };
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-extrabold text-[#13294B]">Tar Heel Tough Board Sync</h3>
          <p className="text-xs text-slate-500">
            Qualifying &amp; Tournament Scoring Averages sync automatically from Power Rankings.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSaveAll}
          disabled={saving}
          className="h-10 rounded-xl bg-[#7BAFD4] px-4 text-xs font-extrabold text-white shadow-xs hover:bg-[#3a8bc2] disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save All Changes'}
        </button>
      </div>

      {status && (
        <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg">
          {status}
        </p>
      )}

      {/* Uploaders: Upgame CSV + Clippd Tournament Screenshot */}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block rounded-xl border border-dashed border-[#7BAFD4] p-3 cursor-pointer hover:bg-[#7BAFD4]/5">
          <span className="block text-xs font-bold text-[#13294B] uppercase">
            1. Upload Upgame Team CSV
          </span>
          <span className="block text-xs text-slate-500 mt-0.5">
            Populates Scramble, SG Sand, 3–6 ft, 3-Putt &amp; GIR %
          </span>
          <input type="file" accept=".csv" onChange={handleUpgameUpload} className="mt-2 text-xs" />
        </label>

        <label className="block rounded-xl border border-dashed border-[#7BAFD4] p-3 cursor-pointer hover:bg-[#7BAFD4]/5">
          <span className="block text-xs font-bold text-[#13294B] uppercase">
            2. Upload Clippd Tournament Screenshot
          </span>
          <span className="block text-xs text-slate-500 mt-0.5">
            {scanningImg ? 'Reading scorecard…' : 'AI extracts 18-hole scores for Gas Pedal & Bounce Back %'}
          </span>
          <input
            type="file"
            accept="image/*"
            disabled={scanningImg}
            onChange={handleClippdScreenshot}
            className="mt-2 text-xs"
          />
        </label>
      </div>

      {/* 18-Hole Qualifying Round Entry (Silent 3-Way Sync + Single Notify Team Button) */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="block text-xs font-extrabold uppercase text-[#13294B]">
              3. Enter 18-Hole Qualifying Round
            </span>
            <span className="text-[11px] text-slate-500">
              Updates Tough Board, Qualifying &amp; Power Rankings silently until you hit Notify Team.
            </span>
          </div>

          <button
            type="button"
            onClick={handleNotifyTeam}
            disabled={notifying}
            className="h-9 rounded-lg bg-emerald-600 px-3.5 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
          >
            {notifying ? 'Sending…' : 'Notify Team'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={qualRoundLabel}
            onChange={(e) => setQualRoundLabel(e.target.value)}
            placeholder="Round 1"
            className="h-9 w-28 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-[#13294B]"
          />
          <input
            type="date"
            value={qualDate}
            onChange={(e) => setQualDate(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#13294B]"
          />
          <select
            value={qualPlayer}
            onChange={(e) => setQualPlayer(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-[#13294B]"
          >
            {DEFAULT_MENS_ROSTER.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleSaveQualifyingRound}
            disabled={savingRound}
            className="h-9 rounded-lg bg-[#13294B] px-3 text-xs font-bold text-white hover:bg-[#1e3f73] disabled:opacity-50"
          >
            {savingRound ? 'Saving…' : 'Save 18-Hole Round'}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-center text-[11px]">
            <thead>
              <tr className="bg-[#13294B] text-white">
                <th className="py-1 px-2 text-left">Hole</th>
                {Array.from({ length: 18 }, (_, i) => (
                  <th key={i} className="py-1 px-1 min-w-[34px]">
                    {i + 1}
                  </th>
                ))}
                <th className="py-1 px-2.5 bg-[#0B192E] text-[#7BAFD4] font-extrabold whitespace-nowrap">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-slate-100">
                <td className="py-1 px-2 text-left font-bold text-slate-600">Par</td>
                {qualPars.map((p, i) => (
                  <td key={i} className="p-0.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={p}
                      onChange={(e) =>
                        setQualPars((prev) => prev.map((v, idx) => (idx === i ? e.target.value : v)))
                      }
                      className="w-7 rounded border border-slate-200 bg-white py-0.5 text-center font-semibold text-slate-700"
                    />
                  </td>
                ))}
                <td className="py-1 px-2.5 font-extrabold text-slate-700 bg-slate-200/70 tnum">
                  {totalPar}
                </td>
              </tr>
              <tr>
                <td className="py-1 px-2 text-left font-bold text-[#13294B]">Score</td>
                {qualScores.map((s, i) => (
                  <td key={i} className="p-0.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={s}
                      placeholder="-"
                      onChange={(e) =>
                        setQualScores((prev) => prev.map((v, idx) => (idx === i ? e.target.value : v)))
                      }
                      className="w-7 rounded border border-[#7BAFD4] bg-white py-0.5 text-center font-bold text-[#13294B]"
                    />
                  </td>
                ))}
                <td className="py-1 px-2.5 font-extrabold text-[#13294B] bg-[#7BAFD4]/20 tnum whitespace-nowrap">
                  {enteredScoresCount > 0 ? `${totalScore}${scoreToParStr}` : '—'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Manual Override & Bounce Back Baseline Grid */}
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#13294B] text-white">
              <th className="py-2 px-3 font-bold sticky left-0 bg-[#13294B] z-10 whitespace-nowrap">
                Player
              </th>
              {EDIT_FIELDS.map((f) => (
                <th key={f.key} className="py-2 px-2 font-bold text-center whitespace-nowrap">
                  {f.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row, idx) => (
              <tr key={row.playerName} className="hover:bg-slate-50">
                <td className="py-1.5 px-3 font-bold text-[#13294B] sticky left-0 bg-white z-10 whitespace-nowrap border-r border-slate-100">
                  {row.playerName}
                </td>
                {EDIT_FIELDS.map((f) => (
                  <td key={f.key} className="p-1">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={row[f.key]}
                      placeholder={f.placeholder}
                      onChange={(e) => handleCellChange(idx, f.key, e.target.value)}
                      className="w-20 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-center tnum text-xs text-[#13294B] focus:border-[#7BAFD4] focus:outline-none"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
            {/* Collapsible Recent Scorecards (Undo / Delete) */}
      <div className="border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={() => setShowRecent((v) => !v)}
          className="flex w-full items-center justify-between text-left text-xs font-bold text-slate-600 hover:text-[#13294B]"
        >
          <span>Recent 18-Hole Scorecards ({recentCards.length})</span>
          <span className="text-[#7BAFD4]">{showRecent ? 'Hide ▲' : 'Show / Undo ▼'}</span>
        </button>

        {showRecent && (
          <div className="mt-2 max-h-56 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50">
            {recentCards.length === 0 ? (
              <p className="p-3 text-center text-xs text-slate-400">No scorecards logged yet.</p>
            ) : (
              recentCards.map((c) => {
                const player = rows.find((r) => r.playerId === c.player_id)?.playerName || 'Player';
                const total = Array.isArray(c.scores)
                  ? c.scores.reduce((a: number, b: number) => a + Number(b || 0), 0)
                  : '—';
                return (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-[#13294B]">{player}</span>
                      <span className="ml-2 text-slate-500">
                        {c.round_type} • Total: {total}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteScorecard(c.id, `${player} (${total})`)}
                      className="rounded-md border border-rose-200 bg-white px-2 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50"
                    >
                      Delete
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};
