import {
    AdminStatsCustomPlanGroup,
    AdminStatsCustomPlans,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { getAccountKind, StatsUser } from './stats';

/**
 * Stats on members' custom training plans, from the plans saved on each account.
 * Only plans that still exist are seen: a deleted plan leaves no trace.
 */

/** The fields of a requirement the custom plan stats need. */
export interface PlanRequirement {
    id: string;
    name: string;
    category: string;
}

/** The upper bounds of the plan sizes counted together: 0, 1–3, 4–6, 7–10, 11–15, 16+ tasks. */
const SIZE_BOUNDS = [0, 3, 6, 10, 15];
const TOP_TASKS = 25;
const DAY_MS = 24 * 60 * 60 * 1000;
const OTHER_BUCKET = 'Own bucket';

const emptyGroup = (): AdminStatsCustomPlanGroup => ({
    members: 0,
    plans: 0,
    usingPlan: 0,
    active30: 0,
    buckets: 0,
    tasks: 0,
    dojoTasks: 0,
    customTasks: 0,
});

function sizeBucket(tasks: number): number {
    const index = SIZE_BOUNDS.findIndex((bound) => tasks <= bound);
    return index < 0 ? SIZE_BOUNDS.length : index;
}

/**
 * Counts the custom plans members have, what is in them and when they were made.
 * @param users Every account, with its custom plans.
 * @param requirements Every Dojo task.
 * @param now The current time.
 */
export function computeCustomPlanStats(
    users: Iterable<StatsUser>,
    requirements: PlanRequirement[],
    now: Date,
): AdminStatsCustomPlans {
    const dojoTasks = new Map(requirements.map((task) => [task.id, task]));
    const categories = new Set(requirements.map((task) => task.category));
    const groups = { all: emptyGroup(), free: emptyGroup(), paying: emptyGroup() };
    const sizes = SIZE_BOUNDS.map(() => 0).concat(0);
    const created = new Map<string, { day: string; plans: number; members: number }>();
    const buckets = new Map<string, { name: string; buckets: number; tasks: number }>();
    const tasks = new Map<string, { plans: number; members: number }>();

    const createdRow = (time: number) => {
        const day = new Date(time).toISOString().slice(0, 10);
        let row = created.get(day);
        if (!row) {
            row = { day, plans: 0, members: 0 };
            created.set(day, row);
        }
        return row;
    };

    for (const user of users) {
        const plans = (user.customPlans ?? []).filter((plan) => plan?.id);
        if (plans.length === 0) continue;

        const kind = getAccountKind(user);
        const memberGroups = [groups.all];
        if (kind === 'free' || kind === 'paying') memberGroups.push(groups[kind]);
        // Subscribers always get the Dojo plan, whatever plan they had picked.
        const usingPlan =
            (kind === 'free' || kind === 'churned') &&
            plans.some((plan) => plan.id === user.activePlanId);
        const updated = user.updatedAt ? Date.parse(user.updatedAt) : NaN;
        const active30 = now.getTime() - updated < 30 * DAY_MS;

        for (const group of memberGroups) {
            group.members++;
            if (usingPlan) group.usingPlan++;
            if (active30) group.active30++;
        }

        let firstCreated = Infinity;
        const memberTasks = new Set<string>();
        for (const plan of plans) {
            const time = Date.parse(plan.createdAt ?? '');
            if (!Number.isNaN(time)) {
                createdRow(time).plans++;
                firstCreated = Math.min(firstCreated, time);
            }

            const planTasks = new Set<string>();
            for (const bucket of plan.buckets ?? []) {
                const taskIds = bucket.taskIds ?? [];
                const name =
                    bucket.category ??
                    (categories.has(bucket.name ?? '') ? (bucket.name as string) : OTHER_BUCKET);
                let row = buckets.get(name);
                if (!row) {
                    row = { name, buckets: 0, tasks: 0 };
                    buckets.set(name, row);
                }
                row.buckets++;
                row.tasks += taskIds.length;
                taskIds.forEach((id) => planTasks.add(id));
            }

            let dojo = 0;
            for (const id of planTasks) {
                if (!dojoTasks.has(id)) continue;
                dojo++;
                let row = tasks.get(id);
                if (!row) {
                    row = { plans: 0, members: 0 };
                    tasks.set(id, row);
                }
                row.plans++;
                if (!memberTasks.has(id)) row.members++;
                memberTasks.add(id);
            }

            sizes[sizeBucket(planTasks.size)]++;
            for (const group of memberGroups) {
                group.plans++;
                group.buckets += plan.buckets?.length ?? 0;
                group.tasks += planTasks.size;
                group.dojoTasks += dojo;
                group.customTasks += planTasks.size - dojo;
            }
        }
        if (firstCreated !== Infinity) createdRow(firstCreated).members++;
    }

    return {
        ...groups,
        sizes,
        created: [...created.values()].sort((a, b) => a.day.localeCompare(b.day)),
        buckets: [...buckets.values()].sort((a, b) => b.tasks - a.tasks),
        topTasks: [...tasks.entries()]
            .map(([id, row]) => ({
                name: dojoTasks.get(id)?.name ?? id,
                category: dojoTasks.get(id)?.category ?? '',
                ...row,
            }))
            .sort((a, b) => b.plans - a.plans || a.name.localeCompare(b.name))
            .slice(0, TOP_TASKS),
    };
}
