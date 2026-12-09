import {
    ADMIN_STATS_STARTER_LAUNCH,
    AdminJourneyGroup,
    AdminJourneyMonth,
    AdminJourneyRenewal,
    AdminMemberJourney,
    AdminStarterGroup,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { monthDeadline } from './firstPayments';
import { SubscriptionHistory } from './lifetime';
import { starterGroupOf } from './starterProgress';
import { StatsUser } from './stats';
import { NON_TASK_REQUIREMENTS, UsageEntry } from './usage';

const DAY = 86_400_000;
const CONVERSION_WINDOWS = [7, 30, 90] as const;

interface StarterTask {
    name: string;
    doneAt?: number;
    category: string;
}

interface Member {
    joined: number;
    ratingGroup?: AdminStarterGroup;
    firstTask?: { at: number; category: string };
    trainedInWeekFour: boolean;
    starterInWeekOne: boolean;
}

function monthOf(time: number) {
    return new Date(time).toISOString().slice(0, 7);
}

function groupKeys(ratingGroup: AdminStarterGroup | undefined): AdminJourneyGroup[] {
    return ratingGroup ? ['all', ratingGroup] : ['all'];
}

function newRate() {
    return { count: 0, eligible: 0 };
}

/** Retains only the activity needed for each member's first four weeks. */
export class MemberJourneyBuilder {
    private members = new Map<string, Member>();
    private steps = new Map<
        AdminJourneyGroup,
        Map<
            string,
            { assigned: number; eligible: number; completedWithin7Days: number; days: number[] }
        >
    >();

    constructor(
        users: StatsUser[],
        history: SubscriptionHistory,
        private now: number,
        private categories: ReadonlyMap<string, string>,
    ) {
        for (const user of users) {
            const joined = Date.parse(user.createdAt ?? '');
            if (
                !Number.isFinite(joined) ||
                joined > now ||
                user.paymentInfo?.customerId === 'OVERRIDE' ||
                user.paymentInfo?.customerId === 'WIX' ||
                history.periods
                    .get(user.username)
                    ?.some((period) => period.start < Math.floor(joined / DAY))
            ) {
                continue;
            }
            this.members.set(user.username, {
                joined,
                ratingGroup: starterGroupOf(user.dojoCohort),
                trainedInWeekFour: false,
                starterInWeekOne: false,
            });
        }
    }

    add(entry: UsageEntry) {
        if (!entry.owner || !entry.requirementId || NON_TASK_REQUIREMENTS.has(entry.requirementId))
            return;
        const member = this.members.get(entry.owner);
        if (!member) return;

        // Use when the action was logged so backdated training can't move someone into a cohort window.
        const at = Date.parse(entry.createdAt ?? entry.id ?? '');
        if (
            at < member.joined ||
            at >= member.joined + 28 * DAY ||
            at > this.now ||
            !Number.isFinite(at)
        )
            return;
        const increased = (entry.newCount ?? 0) > (entry.previousCount ?? 0);
        const total = entry.totalCount ?? 0;
        const completed =
            total > 0 && (entry.previousCount ?? 0) < total && (entry.newCount ?? 0) >= total;
        if (completed) {
            this.addCompletion(
                member,
                at,
                entry.requirementCategory ?? this.categories.get(entry.requirementId) ?? 'Other',
            );
        }
        if ((increased || (entry.minutesSpent ?? 0) > 0) && at >= member.joined + 21 * DAY) {
            member.trainedInWeekFour = true;
        }
    }

    addStarter(user: StatsUser, tasks: StarterTask[]) {
        const member = this.members.get(user.username);
        if (!member) return;
        const stamped = tasks.filter(
            ({ doneAt }) => doneAt !== undefined && doneAt >= member.joined && doneAt <= this.now,
        );
        for (const { doneAt, category } of stamped) {
            const at = doneAt!;
            this.addCompletion(member, at, category);
            if (at <= member.joined + 7 * DAY) member.starterInWeekOne = true;
            if (at >= member.joined + 21 * DAY && at < member.joined + 28 * DAY) {
                member.trainedInWeekFour = true;
            }
        }

        if (!stamped.length || member.joined < Date.parse(ADMIN_STATS_STARTER_LAUNCH)) return;
        const start = Math.min(...stamped.map(({ doneAt }) => doneAt!));
        const matured = start + 7 * DAY <= this.now;
        for (const group of groupKeys(member.ratingGroup)) {
            const steps = this.steps.get(group) ?? new Map();
            this.steps.set(group, steps);
            for (const { name, doneAt } of tasks) {
                const row = steps.get(name) ?? {
                    assigned: 0,
                    eligible: 0,
                    completedWithin7Days: 0,
                    days: [],
                };
                row.assigned++;
                if (matured) row.eligible++;
                if (doneAt !== undefined && doneAt >= start && doneAt <= this.now) {
                    const elapsed = (doneAt - start) / DAY;
                    row.days.push(elapsed);
                    if (matured && elapsed <= 7) row.completedWithin7Days++;
                }
                steps.set(name, row);
            }
        }
    }

    private addCompletion(member: Member, at: number, category: string) {
        if (at <= member.joined + 7 * DAY && (!member.firstTask || at < member.firstTask.at)) {
            member.firstTask = { at, category };
        }
    }

    build(payments?: {
        firstPaidAt: ReadonlyMap<string, number>;
        renewals: AdminJourneyRenewal[];
    }): AdminMemberJourney {
        const groups = new Map<AdminJourneyGroup, Map<string, AdminJourneyMonth>>();
        for (const [username, member] of this.members) {
            const month = monthOf(member.joined);
            const age = this.now - member.joined;
            const paidAt = payments?.firstPaidAt.get(username);
            const delay = paidAt === undefined ? Infinity : paidAt - member.joined;
            const anniversary = monthDeadline(member.joined, 12);
            for (const group of groupKeys(member.ratingGroup)) {
                const months = groups.get(group) ?? new Map<string, AdminJourneyMonth>();
                groups.set(group, months);
                const row = months.get(month) ?? {
                    month,
                    conversion: payments
                        ? {
                              7: newRate(),
                              30: newRate(),
                              90: newRate(),
                              days90To360: newRate(),
                              afterOneYear: newRate(),
                          }
                        : undefined,
                    activation: newRate(),
                    firstTasks: Object.create(null) as Record<string, number>,
                    retention: { starter: newRate(), other: newRate() },
                };
                months.set(month, row);
                if (row.conversion) {
                    for (const window of CONVERSION_WINDOWS) {
                        if (age < window * DAY) continue;
                        row.conversion[window].eligible++;
                        if (delay <= window * DAY) {
                            row.conversion[window].count++;
                        }
                    }
                }
                if (age >= 360 * DAY && row.conversion?.days90To360) {
                    row.conversion.days90To360.eligible++;
                    if (delay > 90 * DAY && delay <= 360 * DAY) row.conversion.days90To360.count++;
                }
                if (anniversary <= this.now && row.conversion?.afterOneYear) {
                    row.conversion.afterOneYear.eligible++;
                    if (paidAt !== undefined && paidAt > anniversary)
                        row.conversion.afterOneYear.count++;
                }
                if (age >= 7 * DAY) {
                    row.activation.eligible++;
                    if (member.firstTask) {
                        row.activation.count++;
                        const category = member.firstTask.category;
                        row.firstTasks[category] = (row.firstTasks[category] ?? 0) + 1;
                    }
                }
                if (age >= 28 * DAY && member.firstTask) {
                    const group = row.retention[member.starterInWeekOne ? 'starter' : 'other'];
                    group.eligible++;
                    if (member.trainedInWeekFour) group.count++;
                }
            }
        }
        return {
            ratingGroups: Object.fromEntries(
                [...groups].map(([key, months]) => [
                    key,
                    [...months.values()].sort((a, b) => a.month.localeCompare(b.month)),
                ]),
            ),
            starterTasks: Object.fromEntries(
                [...this.steps].map(([group, steps]) => [
                    group,
                    [...steps].map(([name, { assigned, eligible, completedWithin7Days, days }]) => {
                        days.sort((a, b) => a - b);
                        const middle = Math.floor(days.length / 2);
                        return {
                            name,
                            assigned,
                            eligible,
                            completed: days.length,
                            completedWithin7Days,
                            medianDays: days.length
                                ? (days[middle] + days[Math.floor((days.length - 1) / 2)]) / 2
                                : null,
                        };
                    }),
                ]),
            ),
            renewals: payments?.renewals,
        };
    }
}
