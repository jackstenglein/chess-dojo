import { answerDailyMix, checkDailyMix } from '@/api/dojoDrillsApi';
import {
    CheckDailyMixRequest,
    DAILY_MIX_LEVELS,
    DAILY_MIX_SIZE,
    DailyMixRecord,
    dailyMixScorecard,
    DailyMixSet,
    GetDailyMixSetRequest,
    getDailyMixSetSchema,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { visitorNameSchema } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMixName';
import { openStreakDays } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMixStreak';
import { AxiosResponse, isAxiosError } from 'axios';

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
        // It used to be kept only until the tab is closed.
        return localStorage.getItem(NAME_KEY) ?? sessionStorage.getItem(NAME_KEY) ?? '';
    } catch {
        return '';
    }
}

export function setGuestName(name: string) {
    try {
        localStorage.setItem(NAME_KEY, name);
    } catch {
        // As with the answers, they are only asked again.
    }
}

const ID_KEY = 'daily-mix-guest-id';

/** Returns the secret id that the visitor's results are saved under, if they have any. */
function getGuestId(): string | undefined {
    try {
        return localStorage.getItem(ID_KEY) ?? undefined;
    } catch {
        return undefined;
    }
}

/**
 * Judges the visitor's answers so far. If they finish the set, it goes on the leaderboard under
 * the name they gave.
 */
export async function checkGuestAnswers(
    { date, level }: GetDailyMixSetRequest,
    answers: Pick<Answers[number], 'move' | 'ms'>[],
): Promise<AxiosResponse<DailyMixSet>> {
    const request: CheckDailyMixRequest = {
        date,
        level,
        answers: answers.map(({ move, ms }) => ({ move, ms })),
    };
    const name = visitorNameSchema.safeParse(getGuestName());
    if (name.success) {
        try {
            const id = getGuestId() ?? crypto.randomUUID();
            localStorage.setItem(ID_KEY, id);
            request.visitor = { id, name: name.data };
            request.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        } catch {
            // Without a place to keep the id, every set would be listed as someone else's.
        }
    }
    const response = await checkDailyMix(request);
    const username = response.data.review?.visitor;
    if (username) {
        try {
            localStorage.setItem(USERNAME_KEY, username);
            localStorage.setItem(LISTED_KEY, JSON.stringify([...listedSets(), keyOf(request)]));
        } catch {
            // Their row on the leaderboard is not marked, and the set is sent again next time.
        }
    }
    return response;
}

const USERNAME_KEY = 'daily-mix-guest-username';
const LISTED_KEY = 'daily-mix-guest-listed';

/** Returns the keys of the visitor's sets that are on the leaderboard. */
function listedSets(): string[] {
    try {
        return JSON.parse(localStorage.getItem(LISTED_KEY) ?? '[]') as string[];
    } catch {
        return [];
    }
}

/**
 * Returns the visitor's finished sets that are not on the leaderboard, such as those from before
 * visitors were listed.
 */
export function unlistedGuestSets(): GetDailyMixSetRequest[] {
    const listed = listedSets();
    return listGuestSets().filter(
        (set) => !listed.includes(keyOf(set)) && getGuestAnswers(set).length >= DAILY_MIX_SIZE,
    );
}

/** Returns whether the visitor has given a name that can be on the leaderboard. */
export const hasListableName = () => visitorNameSchema.safeParse(getGuestName()).success;

let listing: Promise<void> | undefined;

/**
 * Puts all finished sets of the visitor on the leaderboard, under the name they gave. What can't
 * be sent is tried again on the next visit.
 */
export function listGuestResults(): Promise<void> {
    listing ??= (async () => {
        // One after the other, as the first one makes the visitor's id.
        for (const set of unlistedGuestSets()) {
            await checkGuestAnswers(set, getGuestAnswers(set)).catch(() => undefined);
        }
    })().finally(() => (listing = undefined));
    return listing;
}

/** Returns the username that the visitor has on the leaderboard, if they are on it. */
export function getGuestUsername(): string | undefined {
    try {
        return localStorage.getItem(USERNAME_KEY) ?? undefined;
    } catch {
        return undefined;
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
    const visitorId = getGuestId();
    let saved: Answers = [];
    for (const [index, { move, ms }] of answers.entries()) {
        // Saved before, if this was interrupted, or filled in as the time was up.
        if (index < saved.length) continue;
        const { data } = await answerDailyMix({ ...set, index, move, ms, timezone, visitorId });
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
