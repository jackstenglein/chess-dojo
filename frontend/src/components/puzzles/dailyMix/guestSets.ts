import {
    DAILY_MIX_LEVELS,
    DailyMixRecord,
    dailyMixScorecard,
    DailyMixSet,
    GetDailyMixSetRequest,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';

type Answers = DailyMixSet['answers'];

const keyOf = ({ date, level }: GetDailyMixSetRequest) => `daily-mix-guest:${date}:${level}`;

/**
 * Returns the answers of someone who is not signed in. They are only kept until the tab is
 * closed, so that a reload does not lose the set.
 */
export function getGuestAnswers(set: GetDailyMixSetRequest): Answers {
    try {
        return JSON.parse(sessionStorage.getItem(keyOf(set)) ?? '[]') as Answers;
    } catch {
        return [];
    }
}

export function setGuestAnswers(set: DailyMixSet) {
    try {
        sessionStorage.setItem(keyOf(set), JSON.stringify(set.answers));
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
