import {
    ADMIN_STATS_STARTER_LAUNCH,
    AdminStatsStarter,
    AdminStatsStarterGroup,
    AdminStatsStarterStep,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { getAccountKind, hasStartedStarterPlan, NO_COHORT, StatsUser } from './stats';

/**
 * Progress through the Dojo Starter Plan, worked out the way the training plan
 * does (frontend starterPlan.ts): a member's plan is the Welcome to the Dojo
 * tasks of their cohort, one classical game, one annotated game, one endgame
 * algorithm and, for paid members, the master games task. A task is done if
 * the member marked it done on the Starter Plan or has progress on it already.
 * The Dojo Rush step is left out: runs are not saved on the account.
 */

const CLASSICAL_GAMES_TASK_ID = '38f46441-7a4e-4506-8632-166bcbe78baf';
const ANNOTATE_GAMES_TASK_ID = '4d23d689-1284-46e6-b2a2-4b4bfdc37174';
const WELCOME_CATEGORY = 'Welcome to the Dojo';
const ENDGAME_CATEGORY = 'Endgame';
/** Welcome tasks the Starter Plan leaves for the full plan. */
const EXCLUDED_WELCOME_TASKS = [/training partner/i, /weekly training plan/i];
const ALL_COHORTS = 'ALL_COHORTS';

const STARTER_TASK_PREFIX = 'starter:';
const STARTER_UNDONE_PREFIX = 'starterUndone:';
const STARTER_PLAN_FINISHED_KEY = 'StarterPlan';

/** The fields of a requirement the Starter Plan stats need. */
export interface StarterRequirement {
    id: string;
    name: string;
    category: string;
    status?: string;
    isFree?: boolean;
    sortPriority?: string;
    startCount?: number;
    /** The cohorts the task is open to, as the keys. */
    counts?: Record<string, unknown>;
}

type StepKind = 'welcome' | 'classical' | 'annotate' | 'endgame' | 'master';

/** The names of the steps that are one task picked from several. */
const STEP_NAMES: Record<Exclude<StepKind, 'welcome'>, string> = {
    classical: 'Play a classical game',
    annotate: 'Annotate a classical game',
    endgame: 'Complete an endgame algorithm position',
    master: 'Study master games',
};

/** Returns which step of the Starter Plan a task belongs to, if any. */
export function starterStepOf(task: StarterRequirement): StepKind | undefined {
    if (task.status && task.status !== 'ACTIVE') return undefined;
    if (task.id === CLASSICAL_GAMES_TASK_ID) return 'classical';
    if (task.id === ANNOTATE_GAMES_TASK_ID) return 'annotate';
    if (task.category === WELCOME_CATEGORY) {
        return EXCLUDED_WELCOME_TASKS.some((pattern) => pattern.test(task.name))
            ? undefined
            : 'welcome';
    }
    if (task.category === ENDGAME_CATEGORY && /algorithm/i.test(task.name)) return 'endgame';
    if (/master games/i.test(task.name) && !/guide/i.test(task.name)) return 'master';
    return undefined;
}

/** Returns the ids of every task that can be on a Starter Plan. */
export function starterTaskIds(requirements: StarterRequirement[]): string[] {
    return requirements.filter((task) => starterStepOf(task)).map((task) => task.id);
}

/** Welcome tasks that differ by cohort ("Watch How to Make 1500") are shown as one step. */
function welcomeStepName(name: string): string {
    return name.replace(/(How to Make) \d+$/i, '$1 [your next rating]');
}

/** One member's Starter Plan: how many tasks it has and which are done. */
export interface StarterMemberPlan {
    /** The tasks on the member's plan. */
    size: number;
    /** The tasks done. */
    done: number;
    /** When the member marked a task of the plan done (ms), for the tasks done that way. */
    doneTimes: number[];
}

const emptyGroup = (): AdminStatsStarterGroup => ({
    started: 0,
    finished: 0,
    completed: 0,
    tasksDone: 0,
    tasksTotal: 0,
    percentSum: 0,
    minutes: 0,
    distribution: [0, 0, 0, 0, 0, 0],
});

/** Returns the distribution bucket of a share of tasks done. */
function bucketOf(percent: number): number {
    if (percent <= 0) return 0;
    if (percent >= 100) return 5;
    return 1 + Math.floor(percent / 25);
}

/**
 * Counts how far the members who began the Dojo Starter Plan got through it.
 * @param users Every account, with tutorials and their progress on the starter tasks.
 * @param requirements Every Dojo task.
 * @param since Only members who joined, or marked a starter task done, from this time on
 *   (ms) are counted. Defaults to the launch on the live site.
 * @param onMember Called for each member counted, with their share of tasks done (0 to 100)
 *   and their plan.
 */
export function computeStarterStats(
    users: Iterable<StatsUser>,
    requirements: StarterRequirement[],
    since: number = Date.parse(ADMIN_STATS_STARTER_LAUNCH),
    onMember?: (
        user: StatsUser,
        percent: number,
        plan: StarterMemberPlan,
        tasks: { name: string; doneAt?: number; category: string }[],
    ) => void,
): AdminStatsStarter {
    const tasks = requirements
        .map((task) => ({ task, step: starterStepOf(task) }))
        .filter((t): t is { task: StarterRequirement; step: StepKind } => !!t.step)
        .sort((a, b) => (a.task.sortPriority ?? '').localeCompare(b.task.sortPriority ?? ''));

    const groups = { all: emptyGroup(), free: emptyGroup(), paying: emptyGroup() };
    const steps = new Map<string, AdminStatsStarterStep & { order: string }>();

    for (const user of users) {
        const cohort = user.dojoCohort;
        if (!cohort || cohort === NO_COHORT || !hasStartedStarterPlan(user.tutorials)) continue;

        const kind = getAccountKind(user);
        // Free members only get free tasks, as on the training plan.
        const freeOnly = kind === 'free' || kind === 'churned';
        const tutorials = user.tutorials ?? {};
        const records = new Map<string, number>();
        const recordTimes = new Map<string, number>();
        let latest = user.createdAt ? Date.parse(user.createdAt) || 0 : 0;
        for (const [key, value] of Object.entries(tutorials)) {
            if (!value || !key.startsWith(STARTER_TASK_PREFIX)) continue;
            const [taskId, minutes, time] = key.slice(STARTER_TASK_PREFIX.length).split(':');
            records.set(taskId, Number(minutes) || 0);
            if (Number(time) > 0) recordTimes.set(taskId, Number(time));
            latest = Math.max(latest, Number(time) || 0);
        }
        if (latest < since) continue;

        const isDone = (task: StarterRequirement) => {
            if (records.has(task.id)) return true;
            if (tutorials[`${STARTER_UNDONE_PREFIX}${task.id}`]) return false;
            const counts = Object.values(user.progress?.[task.id]?.counts ?? {});
            return counts.some((count) => count > (task.startCount ?? 0));
        };

        const open = tasks.filter(
            ({ task }) =>
                (!freeOnly || task.isFree) &&
                !!task.counts &&
                (cohort in task.counts || ALL_COHORTS in task.counts),
        );
        /** The member's plan: each task with the step name it is counted under. */
        const plan: { task: StarterRequirement; name: string; order: string }[] = [];
        for (const { task } of open.filter((t) => t.step === 'welcome')) {
            plan.push({
                task,
                name: welcomeStepName(task.name),
                order: `0${task.sortPriority ?? ''}`,
            });
        }
        (['classical', 'annotate', 'endgame', 'master'] as const).forEach((step, i) => {
            // A step of one task out of several takes one already done, else the first.
            const options = open.filter((t) => t.step === step).map((t) => t.task);
            const chosen = options.find(isDone) ?? options[0];
            if (chosen) plan.push({ task: chosen, name: STEP_NAMES[step], order: `${i + 1}` });
        });
        if (plan.length === 0) continue;

        let done = 0;
        for (const { task, name, order } of plan) {
            let step = steps.get(name);
            if (!step) {
                step = { name, members: 0, done: 0, freeMembers: 0, freeDone: 0, order };
                steps.set(name, step);
            }
            const taskDone = isDone(task);
            step.members++;
            if (kind === 'free') step.freeMembers++;
            if (taskDone) {
                done++;
                step.done++;
                if (kind === 'free') step.freeDone++;
            }
        }

        const percent = (100 * done) / plan.length;
        onMember?.(
            user,
            percent,
            {
                size: plan.length,
                done,
                doneTimes: plan.flatMap(({ task }) => recordTimes.get(task.id) ?? []),
            },
            plan.map(({ task, name }) => ({
                name,
                doneAt: recordTimes.get(task.id),
                category: task.category,
            })),
        );
        const finished = !!tutorials[STARTER_PLAN_FINISHED_KEY];
        const minutes = [...records.values()].reduce((sum, m) => sum + m, 0);
        const memberGroups = [groups.all];
        if (kind === 'free' || kind === 'paying') memberGroups.push(groups[kind]);
        for (const group of memberGroups) {
            group.started++;
            if (finished) group.finished++;
            if (finished && done >= plan.length) group.completed++;
            group.tasksDone += done;
            group.tasksTotal += plan.length;
            group.percentSum += percent;
            group.minutes += minutes;
            group.distribution[bucketOf(percent)]++;
        }
    }

    return {
        ...groups,
        steps: [...steps.values()]
            .sort((a, b) => a.order.localeCompare(b.order))
            .map(({ order: _order, ...step }) => step),
    };
}
