import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { parseUpgameCsv } from '@/lib/toughBoard';
import { DEFAULT_MENS_ROSTER } from '@/lib/qualifying';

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

// Finley par layout (Front 34, Back 36 = Par 70)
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

export const ToughBoardAdminSync: React.FC<{ season?: string }> = ({ season = '2026-27' }) => {
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [status, setStatus] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  const [qualPlayer, setQualPlayer] = useState<string>(DEFAULT_MENS_ROSTER[0]);
  const [qualPars, setQualPars] = useState<string[]>(DEFAULT_PARS.map(String));
  const [qualScores, setQualScores] = useState<string[]>(Array(18).fill(''));
  const [savingRound, setSavingRound] = useState<boolean>(false);
  const [scanningImg, setScanningImg] = useState<boolean>(false);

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
    const { error } = await sb.from('tough_board_scorecards').insert({
      player_id: match.playerId,
      season,
      round_type: 'Qualifying',
      pars,
      scores,
    });
    setSavingRound(false);

    if (error) {
      setStatus(`Error saving round: ${error.message}`);
    } else {
      setQualScores(Array(18).fill(''));
      setStatus(`Saved 18-hole Qualifying round (${totalScore}) for ${qualPlayer}! Gas Pedal & Bounce Back % updated.`);
    }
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

      if (error || !data?.pars || !Array.isArray(data?.players)) {
        throw new Error(error?.message || 'Could not parse scorecard from screenshot');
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

      {/* 18-Hole Qualifying Round Entry */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase text-[#13294B]">
            3. Enter 18-Hole Qualifying Round
          </span>
          <div className="flex items-center gap-2">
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
    </div>
  );
};
