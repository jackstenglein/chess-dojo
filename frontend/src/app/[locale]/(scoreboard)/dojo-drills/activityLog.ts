import { ApiContextType } from '@/api/Api';
import {
    VISION_TRAINER_TASK_ID,
    visionTrainerTask,
} from '@/components/profile/trainingPlan/visionTrainerTask';
import { RequirementProgress } from '@/database/requirement';
import { TimelineEntry } from '@/database/timeline';
import { ALL_COHORTS, User } from '@/database/user';
import { DojoDrillsEvent } from '@jackstenglein/chess-dojo-common/src/dojoDrills/api';

const MINUTE = 60_000;

/** Training again within this time of the last logged minutes carries on the same entry. */
const SESSION_MS = 30 * MINUTE;

/** While a member trains, their time is saved this many minutes at a time. */
const SAVE_MINUTES = 2;

/** What each drill is called in the activity feed. */
const DRILL_NAMES: Record<string, string> = {
    colors: 'Square Color',
    vision: 'Piece Vision',
    frozen: 'Stepping Stone',
    puzzles: 'Blindfold Puzzles',
    resource: 'Opponent’s Resource',
    games: 'Deep Visualization',
};

/** Training that is one entry on the timeline. */
interface Session {
    entry: TimelineEntry;
    progress: RequirementProgress;
    drills: string[];
    /** When minutes were last added. */
    at: number;
}

/** What is kept in the browser, per member. */
interface Saved {
    /** Time not logged yet. */
    ms: number;
    /** The drills something was finished in since the last save. */
    drills: string[];
    session?: Session;
}

/** The parts of the API that the log uses. */
export type ActivityApi = Pick<
    ApiContextType,
    'updateUser' | 'updateUserProgress' | 'updateUserTimeline'
>;

/** "Practiced Square Color and Piece Vision". */
export function activityNotes(drills: string[]): string {
    const names = Object.keys(DRILL_NAMES)
        .filter((d) => drills.includes(d))
        .map((d) => DRILL_NAMES[d]);
    const last = names.pop();
    return `Practiced ${names.length ? `${names.join(', ')} and ` : ''}${last}`;
}

/**
 * Logs the time a member spends in the Vision Trainer to their training plan, under Tactics. Each
 * session is one timeline entry that grows. Only whole minutes are logged, and nothing until a
 * puzzle or run was finished; the rest is kept in the browser for the next visit.
 */
export class ActivityLog {
    private readonly key: string;
    private memory: Saved = { ms: 0, drills: [] };
    private saving = false;
    private taskAdded = false;
    /** The task's progress as of the last write (the user object can lag behind). */
    private progress?: RequirementProgress;

    constructor(
        username: string,
        private readonly latest: () => { user?: User; api: ActivityApi },
    ) {
        this.key = `dojoDrills.activity.${username}`;
    }

    /** Takes in an event from the app. */
    add(event: Partial<DojoDrillsEvent>) {
        const saved = this.read();
        const drill = event.drill ?? event.run;
        if (event.type === 'time') {
            this.write({ ...saved, ms: saved.ms + (event.ms ?? 0) });
            void this.save(SAVE_MINUTES);
        } else if ((event.type === 'puzzle' || event.type === 'run') && drill) {
            if (!saved.drills.includes(drill)) {
                this.write({ ...saved, drills: [...saved.drills, drill] });
            }
        }
    }

    /** Logs the whole minutes that are waiting, if there are at least `least`. */
    async save(least = 1) {
        const { user, api } = this.latest();
        const { ms, drills, session: last } = this.read();
        const minutes = Math.floor(ms / MINUTE);
        const now = Date.now();
        const current =
            last &&
            last.entry.cohort === user?.dojoCohort &&
            now - last.at < SESSION_MS &&
            new Date(last.at).toDateString() === new Date(now).toDateString()
                ? last
                : undefined;
        if (this.saving || !user?.dojoCohort || minutes < least) return;
        if (!current && drills.length === 0) return;

        this.saving = true;
        // Taken off first, so that closing the page while saving never logs the time twice.
        this.write({ ...this.read(), ms: ms - minutes * MINUTE, drills: [] });
        try {
            const all = [...new Set([...(current?.drills ?? []), ...drills])];
            const made = current
                ? await this.grow(user, api, current, minutes, activityNotes(all))
                : await this.start(user, api, minutes, activityNotes(all));
            this.progress = made.progress;
            this.write({ ...this.read(), session: { ...made, drills: all, at: now } });
        } catch {
            // Offline or a server error: put back, and tried again later.
            const saved = this.read();
            this.write({
                ...saved,
                ms: saved.ms + minutes * MINUTE,
                drills: [...new Set([...drills, ...saved.drills])],
            });
        } finally {
            this.saving = false;
        }
    }

    /** Starts a timeline entry. The first one also puts the task on the training plan. */
    private async start(user: User, api: ActivityApi, minutes: number, notes: string) {
        if (
            !this.taskAdded &&
            !user.customTasks?.some((task) => task.id === VISION_TRAINER_TASK_ID)
        ) {
            await api.updateUser({
                customTasks: [...(user.customTasks ?? []), visionTrainerTask(user.username)],
            });
        }
        this.taskAdded = true;
        const before = this.progressOf(user)?.counts?.[ALL_COHORTS] ?? 0;
        const { data } = await api.updateUserProgress({
            requirementId: VISION_TRAINER_TASK_ID,
            cohort: user.dojoCohort,
            previousCount: before,
            newCount: before + minutes,
            incrementalMinutesSpent: minutes,
            date: null,
            notes,
        });
        // Not a custom task's entry, so that the time shows like any other training.
        const entry: TimelineEntry = { ...data.timelineEntry, isCustomRequirement: false };
        const progress = data.user.progress[VISION_TRAINER_TASK_ID];
        try {
            await this.update(api, entry, progress);
        } catch {
            // The time is logged. Trying again would log it twice.
        }
        return { entry, progress };
    }

    /** Adds minutes to the entry of the session. */
    private async grow(
        user: User,
        api: ActivityApi,
        session: Session,
        minutes: number,
        notes: string,
    ) {
        const before = this.progressOf(user) ?? session.progress;
        const cohort = user.dojoCohort;
        const total = (before.minutesSpent?.[cohort] ?? 0) + minutes;
        const count = (before.counts?.[ALL_COHORTS] ?? 0) + minutes;
        const progress: RequirementProgress = {
            ...before,
            minutesSpent: { ...before.minutesSpent, [cohort]: total },
            counts: { ...before.counts, [ALL_COHORTS]: count },
            updatedAt: new Date().toISOString(),
        };
        const entry: TimelineEntry = {
            ...session.entry,
            minutesSpent: session.entry.minutesSpent + minutes,
            totalMinutesSpent: total,
            newCount: count,
            notes,
        };
        await this.update(api, entry, progress);
        return { entry, progress };
    }

    private update(api: ActivityApi, entry: TimelineEntry, progress: RequirementProgress) {
        return api.updateUserTimeline({
            requirementId: VISION_TRAINER_TASK_ID,
            progress,
            updated: [entry],
            deleted: [],
        });
    }

    private progressOf(user: User): RequirementProgress | undefined {
        return this.progress ?? user.progress?.[VISION_TRAINER_TASK_ID];
    }

    private read(): Saved {
        try {
            const saved = localStorage.getItem(this.key);
            return saved ? (JSON.parse(saved) as Saved) : this.memory;
        } catch {
            return this.memory;
        }
    }

    private write(saved: Saved) {
        this.memory = saved;
        try {
            localStorage.setItem(this.key, JSON.stringify(saved));
        } catch {
            // No storage (private browsing): kept in memory only.
        }
    }
}
