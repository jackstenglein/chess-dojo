import { OtbTournament } from '@/api/external/otb';
import { RatingSystem } from '@/database/user';
import { StoredGameResult } from '@jackstenglein/chess-dojo-common/src/gameResults/api';
import { fideDpTable } from '@jackstenglein/chess-dojo-common/src/ratings/performanceRating';

export type ResultOutcome = 'win' | 'loss' | 'draw';

/** Platforms on the Results tab: online (stored results) and over-the-board (OTB service). */
export type ResultPlatform =
    RatingSystem.Lichess | RatingSystem.Chesscom | RatingSystem.Fide | RatingSystem.Uscf;

/**
 * A game result tagged with its platform: a stored online result, or an over-the-board game
 * from the OTB service.
 */
export interface UnifiedResult extends Omit<StoredGameResult, 'color'> {
    platform: ResultPlatform;
    /** 'unknown' for US Chess games where the color wasn't recorded. */
    color: 'white' | 'black' | 'unknown';
}

export interface ResultsBreakdown {
    games: number;
    wins: number;
    losses: number;
    draws: number;
    winRate: number;
}

/** OTB time control (FIDE type / USCF system) to tab time class. */
function otbTimeClass(code?: string): string {
    switch ((code || '').toLowerCase()) {
        case 'standard':
        case 'r':
            return 'classical';
        case 'rapid':
        case 'q':
            return 'rapid';
        default:
            return 'blitz';
    }
}

function otbColor(color?: string): 'white' | 'black' | 'unknown' {
    const c = (color || '').toLowerCase();
    return c === 'white' || c === 'black' ? c : 'unknown';
}

function otbOutcome(score?: number): ResultOutcome | undefined {
    if (score === 1) return 'win';
    if (score === 0.5) return 'draw';
    if (score === 0) return 'loss';
    return undefined;
}

/**
 * Converts one FIDE tournament's per-opponent rows into unified results.
 * Multi-game aggregate rows are skipped (a result can't be attributed).
 */
export function toUnifiedFideResults(tournament: OtbTournament, index: number): UnifiedResult[] {
    const date = Date.parse(tournament.start || '') || 0;
    const out: UnifiedResult[] = [];
    (tournament.rounds || []).forEach((g, i) => {
        if (g.games !== 1) return;
        const outcome = otbOutcome(g.score);
        if (!outcome) return;
        out.push({
            id: `fide-${index}-${i}`,
            platform: RatingSystem.Fide,
            url: tournament.report_url || '',
            date,
            opponent: g.opp,
            opponentRating: g.rating && g.rating > 0 ? g.rating : undefined,
            myRating: undefined,
            color: otbColor(g.color),
            outcome,
            timeClass: otbTimeClass(tournament.rating_type),
        });
    });
    return out;
}

/**
 * Converts one USCF section's per-game rows into unified results.
 * Opponent ratings and per-game dates are not published by US Chess.
 * Sections flagged fide_matched contribute only their USCF-only games —
 * shared games are already covered by the FIDE side (FIDE takes precedence).
 */
export function toUnifiedUscfResults(
    section: OtbTournament,
    uscfId: string,
    index: number,
): UnifiedResult[] {
    const date = Date.parse(section.start || '') || 0;
    const rows = section.fide_matched === true ? (section.uscf_only ?? []) : (section.rounds ?? []);
    const out: UnifiedResult[] = [];
    rows.forEach((g, i) => {
        const outcome = otbOutcome(g.score);
        if (!outcome) return;
        out.push({
            id: `uscf-${index}-${i}`,
            platform: RatingSystem.Uscf,
            url: `https://ratings.uschess.org/player/${uscfId}`,
            date,
            opponent: g.opp,
            opponentRating: undefined,
            myRating: undefined,
            color: otbColor(g.color),
            outcome,
            timeClass: otbTimeClass(g.system),
        });
    });
    return out;
}

function summarize(results: UnifiedResult[]): ResultsBreakdown {
    const games = results.length;
    const wins = results.filter((r) => r.outcome === 'win').length;
    const losses = results.filter((r) => r.outcome === 'loss').length;
    const draws = games - wins - losses;
    const winRate = games > 0 ? (wins / games) * 100 : 0;
    return { games, wins, losses, draws, winRate };
}

/**
 * FIDE performance rating for a set of games (average opponent rating plus
 * the dp offset for the score percentage). Only games with a known opponent
 * rating count — unrated games (e.g. US Chess) are excluded entirely, since
 * a performance without opponent ratings is meaningless.
 */
export function getFidePerformance(games: UnifiedResult[]): number | undefined {
    const rated = games.filter((g) => g.opponentRating !== undefined && g.opponentRating > 0);
    if (rated.length === 0) {
        return undefined;
    }
    const wins = rated.filter((r) => r.outcome === 'win').length;
    const draws = rated.filter((r) => r.outcome === 'draw').length;
    const percentage = ((wins + draws / 2) / rated.length) * 100;
    const opponentRatings = rated
        .map((r) => r.opponentRating)
        .filter((r): r is number => r !== undefined && r > 0);
    const avg = Math.round(opponentRatings.reduce((sum, r) => sum + r, 0) / opponentRatings.length);
    return avg + fideDpTable[Math.round(percentage)];
}

export interface AggregatedResults {
    overall: ResultsBreakdown;
    byPlatform: Partial<Record<ResultPlatform, ResultsBreakdown>>;
    byTimeClass: Record<string, ResultsBreakdown>;
    byColor: Record<'white' | 'black', ResultsBreakdown>;
    /** FIDE performance rating with the white pieces, if computable. */
    whitePerformance?: number;
    /** FIDE performance rating with the black pieces, if computable. */
    blackPerformance?: number;
    /** Overall FIDE performance rating, if computable. */
    performance?: number;
    /** Average rated opponent strength across all results with a known rating. */
    avgOpponentRating?: number;
    /** The longest run of consecutive wins across all results in the period. */
    bestWinStreak: number;
    /** The win against the highest-rated opponent (with a known rating) in the period, if any. */
    bestWin?: UnifiedResult;
}

/** Computes the longest run of consecutive wins. Order doesn't matter. */
function computeBestWinStreak(results: UnifiedResult[]): number {
    let best = 0;
    let current = 0;
    for (const result of results) {
        if (result.outcome === 'win') {
            current++;
            best = Math.max(best, current);
        } else {
            current = 0;
        }
    }
    return best;
}

/** The win against the highest-rated opponent (with a known rating), or undefined if there are none. */
function computeBestWin(results: UnifiedResult[]): UnifiedResult | undefined {
    let best: UnifiedResult | undefined;
    for (const result of results) {
        if (
            result.outcome !== 'win' ||
            result.opponentRating === undefined ||
            result.opponentRating <= 0
        ) {
            continue;
        }
        if (!best || result.opponentRating > (best.opponentRating ?? 0)) {
            best = result;
        }
    }
    return best;
}

/**
 * Aggregates the given results.
 */
export function aggregateResults(results: UnifiedResult[]): AggregatedResults {
    const byPlatform: AggregatedResults['byPlatform'] = {};
    const byTimeClassResults: Record<string, UnifiedResult[]> = {};

    for (const platform of [
        RatingSystem.Lichess,
        RatingSystem.Chesscom,
        RatingSystem.Fide,
        RatingSystem.Uscf,
    ] as const) {
        const platformResults = results.filter((r) => r.platform === platform);
        if (platformResults.length > 0) {
            byPlatform[platform] = summarize(platformResults);
        }
    }

    for (const result of results) {
        (byTimeClassResults[result.timeClass] ??= []).push(result);
    }

    const byTimeClass: Record<string, ResultsBreakdown> = {};
    for (const [timeClass, timeClassResults] of Object.entries(byTimeClassResults)) {
        byTimeClass[timeClass] = summarize(timeClassResults);
    }

    const byColor: AggregatedResults['byColor'] = {
        white: summarize(results.filter((r) => r.color === 'white')),
        black: summarize(results.filter((r) => r.color === 'black')),
    };

    const opponentRatings = results
        .map((r) => r.opponentRating)
        .filter((r): r is number => r !== undefined && r > 0);
    const avgOpponentRating =
        opponentRatings.length > 0
            ? opponentRatings.reduce((sum, r) => sum + r, 0) / opponentRatings.length
            : undefined;

    return {
        overall: summarize(results),
        byPlatform,
        byTimeClass,
        byColor,
        whitePerformance: getFidePerformance(results.filter((r) => r.color === 'white')),
        blackPerformance: getFidePerformance(results.filter((r) => r.color === 'black')),
        performance: getFidePerformance(results),
        avgOpponentRating,
        bestWinStreak: computeBestWinStreak(results),
        bestWin: computeBestWin(results),
    };
}

/**
 * Returns the list of {year, month} pairs (as used by the Chess.com monthly
 * archive API) spanning from `windowDays` ago through the current month.
 */
export function getChesscomArchiveMonths(windowDays: number): { year: string; month: string }[] {
    const months: { year: string; month: string }[] = [];
    const start = new Date();
    start.setDate(start.getDate() - windowDays);

    const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    const now = new Date();

    while (cursor <= now) {
        months.push({
            year: String(cursor.getFullYear()),
            month: String(cursor.getMonth() + 1).padStart(2, '0'),
        });
        cursor.setMonth(cursor.getMonth() + 1);
    }

    return months;
}
