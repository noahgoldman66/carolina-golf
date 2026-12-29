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
  bounce_back_manual: string;
}

const EDIT_FIELDS: { key: keyof Omit<EditableRow, 'playerId' | 'playerName' | 'team'>; label: string; placeholder: string }[] = [
  { key: 'scramble_pct', label: 'Scramble %', placeholder: '55.0' },
  { key: 'sg_sand', label: 'SG Sand', placeholder: '+0.02' },
  { key: 'putt_3_6_pct', label: '3–6 ft %', placeholder: '85.0' },
  { key: 'three_putt_pct', label: '3-Putt %', placeholder: '4.1' },
  { key: 'gir_pct', label: 'GIR %', placeholder: '74.0' },
  { key: 'gas_pedal_manual', label: 'Gas Pedal', placeholder: '-12' },
  { key: 'bounce_back_manual', label: 'Bounce %', placeholder: '21.5' },
];

export const ToughBoardAdminSync: React.FC<{ season?: string }> = ({ season = '2026-27' }) => {
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [status, setStatus] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  const toStr = (val: number | null | undefined) => (val === null || val === undefined ? '' : String(val));
  const toNum = (val: string) => {
    const cleaned = val.replace(/[%+]/g, '').trim();
    if (!cleaned) return null;
    const n = parseFloat(cleaned);
    return Number.isNaN(n) ? null : n;
  };

  const loadRosterStats = async () => {
    const sb = supabase;
    if (!sb) {
      setRows(
        DEFAULT_MENS_ROSTER.map((name) => ({
          playerId: crypto.randomUUID(),
          playerName: name,
          team: 'Men',
          scramble_pct: '',
          sg_sand: '',
          putt_3_6_pct: '',
          three_putt_pct: '',
          gir_pct: '',
          gas_pedal_manual: '',
          bounce_back_manual: '',
        }))
      );
      return;
    }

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
        bounce_back_manual: toStr(existing?.bounce_back_manual),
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
    if (!sb) {
      setStatus('Supabase is not connected in this environment.');
      return;
    }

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
      bounce_back_manual: toNum(r.bounce_back_manual),
      updated_at: new Date().toISOString(),
    }));

    const { error } = await sb
      .from('tough_board_stats')
      .upsert(payload, { onConflict: 'player_id,season' });

    setSaving(false);
    if (error) {
      setStatus(`Error saving stats: ${error.message}`);
    } else {
      setStatus(`Saved Tough Board stats for all ${rows.length} players!`);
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

    setStatus(`Loaded Upgame CSV into grid (${parsedRows.length} players). Click "Save All Changes" to publish.`);
  };

  const handleScorecardUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const sb = supabase;
    if (!sb) {
      setStatus('Supabase is not connected in this environment.');
      return;
    }

    const text = await file.text();
    const lines = text.trim().split(/\r?\n/).slice(1);

    let saved = 0;
    for (const line of lines) {
      const cols = line.split(',').map((c) => c.trim());
      const match = rows.find((r) => r.playerName.toLowerCase() === cols[0]?.toLowerCase());
      if (!match || cols.length < 38) continue;

      const pars = cols.slice(2, 20).map(Number);
      const scores = cols.slice(20, 38).map(Number);

      await sb.from('tough_board_scorecards').insert({
        player_id: match.playerId,
        season,
        round_type: cols[1] || 'Tournament',
        pars,
        scores,
      });
      saved++;
    }

    setStatus(`Uploaded ${saved} 18-hole scorecards. Gas Pedal & Bounce Back % updated.`);
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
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

      {/* CSV Uploaders */}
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
            2. Upload 18-Hole Scorecards CSV
          </span>
          <span className="block text-xs text-slate-500 mt-0.5">
            Auto-calculates Gas Pedal &amp; Bounce Back %
          </span>
          <input type="file" accept=".csv" onChange={handleScorecardUpload} className="mt-2 text-xs" />
        </label>
      </div>

      {status && (
        <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg">
          {status}
        </p>
      )}

      {/* Quick Manual Override Spreadsheet Grid */}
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
                      className="w-20 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-center font-mono text-xs text-[#13294B] focus:border-[#7BAFD4] focus:outline-none"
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
