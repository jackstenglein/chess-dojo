import { answerDailyMix } from '@/api/dojoDrillsApi';
import {
    DAILY_MIX_LEVELS,
    DAILY_MIX_SIZE,
    DailyMixRecord,
    dailyMixScorecard,
    DailyMixSet,
    GetDailyMixSetRequest,
    getDailyMixSetSchema,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { openStreakDays } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMixStreak';
import { isAxiosError } from 'axios';

type Answers = DailyMixSet['answers'];

const PREFIX = 'daily-mix-guest:';

const keyOf = ({ date, level }: GetDailyMixSetRequest) => `${PREFIX}${date}:${level}`;

/**
 * Returns the answers of someone who is not signed in. They are kept on the device until the
 * visitor signs in, and are then saved to their account.
 */
export function getGuestAnswers(set: GetDailyMixSetRequest): Answers {
    try {
        return JSON.parse(localStorage.getItem(keyOf(set)) ?? '[]') as Answers;
    } catch {
        return [];
    }
}

export function setGuestAnswers(set: DailyMixSet) {
    try {
        localStorage.setItem(keyOf(set), JSON.stringify(set.answers));
    } catch {
        // Storage can be full or turned off. The set is then only kept while the page is open.
    }
}

const NAME_KEY = 'daily-mix-guest-name';

/** Returns the name the visitor gave, or nothing if they have not been asked yet. */
export function getGuestName(): string {
    try {
        return sessionStorage.getItem(NAME_KEY) ?? '';
    } catch {
        return '';
    }
}

export function setGuestName(name: string) {
    try {
        sessionStorage.setItem(NAME_KEY, name);
    } catch {
        // As with the answers, they are only asked again.
    }
}

/** Returns how far the visitor is with the sets of the given days. */
export function getGuestRecords(dates: string[]): DailyMixRecord[] {
    return dates
        .flatMap((date) => DAILY_MIX_LEVELS.map((level) => ({ date, level })))
        .map((set) => {
            const { marks, correct, ms } = dailyMixScorecard(getGuestAnswers(set), set.level);
            return { ...set, answered: marks.length, correct, ms };
        })
        .filter((record) => record.answered > 0);
}

/** Returns the days of finished sets that count for the visitor's streak if they sign up today. */
export function guestStreakDays(records: DailyMixRecord[], today: string): string[] {
    const finished = records.filter((r) => r.answered === DAILY_MIX_SIZE).map((r) => r.date);
    return openStreakDays(today).filter((day) => finished.includes(day));
}

/** Returns the sets that the visitor has played on this device, oldest first. */
function listGuestSets(): GetDailyMixSetRequest[] {
    try {
        return Object.keys(localStorage)
            .filter((key) => key.startsWith(PREFIX))
            .sort()
            .flatMap((key) => {
                const [date, level] = key.slice(PREFIX.length).split(':');
                const set = getDailyMixSetSchema.safeParse({ date, level });
                return set.success ? set.data : [];
            });
    } catch {
        return [];
    }
}

export const hasGuestSets = () => listGuestSets().length > 0;

/** Saves a visitor's set to the account they are signed in to now, answer by answer. */
async function keepSet(set: GetDailyMixSetRequest) {
    const answers = getGuestAnswers(set);
    const { timeZone: timezone } = Intl.DateTimeFormat().resolvedOptions();
    let saved: Answers = [];
    for (const [index, { move, ms }] of answers.entries()) {
        // Saved before, if this was interrupted, or filled in as the time was up.
        if (index < saved.length) continue;
        const { data } = await answerDailyMix({ ...set, index, move, ms, timezone });
        saved = data.answers;
        // The member has already played this set, and that result stays.
        if (saved.some((answer, i) => answer.move !== answers[i]?.move)) return;
    }
}

let keeping: Promise<void> | undefined;

/**
 * Saves everything the visitor played on this device to the account they are signed in to now.
 * The server judges the answers again, and its clock decides what counts for the streak. What
 * can't be saved is tried again on the next visit.
 */
export function keepGuestSets(): Promise<void> {
    keeping ??= (async () => {
        for (const set of listGuestSets()) {
            try {
                await keepSet(set);
            } catch (err) {
                // The server will never take these answers, so there is no use in keeping them.
                if (!isAxiosError(err) || err.response?.status !== 400) throw err;
            }
            localStorage.removeItem(keyOf(set));
        }
    })().finally(() => (keeping = undefined));
    return keeping;
}
