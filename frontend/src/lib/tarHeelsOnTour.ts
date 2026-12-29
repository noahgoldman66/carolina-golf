import { useQuery } from "@tanstack/react-query";

export const TAR_HEEL_PROS = [
  "Ben Griffin",
  "Ryan Gerard",
  "David Ford",
  "Austin Hitt",
  "Dylan Menante",
] as const;

export interface TarHeelTourScore {
  player: string;
  tour: "PGA Tour" | "Korn Ferry Tour";
  tournament: string;
  position: string;
  score: string;
  thru: string;
  summary: string;
}

const TOUR_ENDPOINTS: { tour: "PGA Tour" | "Korn Ferry Tour"; url: string }[] = [
  {
    tour: "PGA Tour",
    url: "https://espn.com",
  },
  {
    tour: "Korn Ferry Tour",
    url: "https://espn.com",
  },
];

function extractScore(c: any): string {
  if (typeof c?.score === "string" && c.score.trim()) return c.score.trim();
  if (typeof c?.score?.displayValue === "string") return c.score.displayValue;
  return "E";
}

function extractPosition(c: any): string {
  const pos =
    c?.status?.position?.displayName ??
    c?.position?.displayName ??
    c?.curatedRank?.current;
  if (!pos || pos === "-") return "";
  return String(pos);
}

function extractThru(c: any): string {
  const thru = c?.status?.thru;
  if (thru === 18 || thru === "18" || thru === "F") return "F";
  if (typeof thru === "number" && thru > 0) return `thru ${thru}`;
  if (typeof thru === "string" && thru.trim()) return `thru ${thru.trim()}`;
  const statusText = c?.status?.displayValue;
  if (typeof statusText === "string" && statusText.trim()) return statusText.trim();
  return "";
}

async function fetchTarHeelsOnTour(): Promise<TarHeelTourScore[]> {
  const targetNames = new Set(TAR_HEEL_PROS.map((n) => n.toLowerCase()));
  const results: TarHeelTourScore[] = [];

  const responses = await Promise.allSettled(
    TOUR_ENDPOINTS.map(async ({ tour, url }) => {
      const res = await fetch(url);
      if (!res.ok) return null;
      const json = await res.json();
      return { tour, json };
    }),
  );

  for (const item of responses) {
    if (item.status !== "fulfilled" || !item.value) continue;
    const { tour, json } = item.value;
    const event = json?.events?.[0];
    const tournamentName: string = event?.shortName || event?.name || tour;
    const competitors: any[] = event?.competitions?.[0]?.competitors ?? [];

    for (const c of competitors) {
      const displayName: string = c?.athlete?.displayName ?? "";
      if (!targetNames.has(displayName.toLowerCase())) continue;

      const position = extractPosition(c);
      const score = extractScore(c);
      const thru = extractThru(c);

      const details = [position, thru].filter(Boolean).join(", ");
      const summary = details
        ? `${displayName} ${score} (${details})`
        : `${displayName} ${score}`;

      results.push({
        player: displayName,
        tour,
        tournament: tournamentName,
        position,
        score,
        thru,
        summary,
      });
    }
  }

  // Keep consistent roster order
  return results.sort(
    (a, b) =>
      TAR_HEEL_PROS.findIndex((p) => p.toLowerCase() === a.player.toLowerCase()) -
      TAR_HEEL_PROS.findIndex((p) => p.toLowerCase() === b.player.toLowerCase()),
  );
}

export function useTarHeelsOnTour() {
  return useQuery({
    queryKey: ["tar-heels-on-tour"],
    queryFn: fetchTarHeelsOnTour,
    refetchInterval: 60_000, // Refresh live scores every 60 seconds
    staleTime: 30_000,
  });
}
