import React, { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { parseUpgameCsv } from '@/lib/toughBoard';

export const ToughBoardAdminSync: React.FC<{ season?: string }> = ({ season = '2026-27' }) => {
  const [status, setStatus] = useState<string>('');

  const handleUpgameUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const text = await file.text();
    const parsedRows = parseUpgameCsv(text);

    if (parsedRows.length === 0) {
      setStatus('Could not find player rows in CSV.');
      return;
    }

    const { data: players } = await supabase.from('players').select('id, name, team');

    let updatedCount = 0;
    for (const row of parsedRows) {
      const match = (players || []).find(
        (p: any) => p.name.toLowerCase() === row.playerName.toLowerCase()
      );
      if (!match) continue;

      await supabase.from('tough_board_stats').upsert(
        {
          player_id: match.id,
          player_name: match.name,
          team: match.team || 'Men',
          season,
          scramble_pct: row.scramble_pct,
          sg_sand: row.sg_sand,
          putt_3_6_pct: row.putt_3_6_pct,
          three_putt_pct: row.three_putt_pct,
          gir_pct: row.gir_pct,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'player_id,season' }
      );
      updatedCount++;
    }

    setStatus(`Synced Upgame stats for ${updatedCount} players.`);
  };

  const handleScorecardUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const text = await file.text();
    const lines = text.trim().split(/\r?\n/).slice(1);
    const { data: players } = await supabase.from('players').select('id, name');

    let saved = 0;
    for (const line of lines) {
      const cols = line.split(',').map((c) => c.trim());
      const match = (players || []).find(
        (p: any) => p.name.toLowerCase() === cols[0]?.toLowerCase()
      );
      if (!match || cols.length < 38) continue;

      const pars = cols.slice(2, 20).map(Number);
      const scores = cols.slice(20, 38).map(Number);

      await supabase.from('tough_board_scorecards').insert({
        player_id: match.id,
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
    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
      <h3 className="font-bold text-[#13294B]">Tar Heel Tough Board Sync</h3>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block rounded-lg border border-dashed border-[#7BAFD4] p-3 cursor-pointer hover:bg-[#7BAFD4]/5">
          <span className="block text-xs font-bold text-[#13294B] uppercase">
            1. Upload Upgame Team CSV
          </span>
          <span className="block text-xs text-slate-500 mt-0.5">
            Updates Scramble, SG Sand, 3–6 ft, 3-Putt &amp; GIR %
          </span>
          <input type="file" accept=".csv" onChange={handleUpgameUpload} className="mt-2 text-xs" />
        </label>

        <label className="block rounded-lg border border-dashed border-[#7BAFD4] p-3 cursor-pointer hover:bg-[#7BAFD4]/5">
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
        <p className="text-xs font-medium text-emerald-700 bg-emerald-50 px-3 py-2 rounded-md">
          {status}
        </p>
      )}
    </div>
  );
};
