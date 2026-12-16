'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { useApi } from '@/api/Api';
import { useRequirements } from '@/api/cache/requirements';
import { useAuth } from '@/auth/Auth';
import {
    EDIT_TIME_FLUSH_MINUTES,
    EDIT_TIME_IDLE_CUTOFF_SECONDS,
    OpeningRepertoire,
    resolveSuggestionRequirement,
} from '@/database/openings';
import { getCurrentCount, ScoreboardDisplay } from '@/database/requirement';
import { useEffect, useRef } from 'react';
import { EditTimeTracker } from './editTimeTracker';

const INPUT_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;
const FLUSH_CHECK_INTERVAL_MS = 60_000;

interface RepertoireTimeLoggerProps {
    repertoire: OpeningRepertoire;
}

/**
 * Logs the time the owner spends working in a repertoire that was created from a training
 * plan task to that task's minutes. Renders nothing.
 *
 * Time counts only while the tab is visible and the user is giving input (see
 * EditTimeTracker). Whole minutes are logged once EDIT_TIME_FLUSH_MINUTES have built up,
 * and whatever is left (at least one minute) when the tab is hidden or closed or the editor
 * unmounts. Drills and sparring are separate pages that log their own time, and this
 * component only counts while the editor is open and visible, so the two never overlap.
 */
export default function RepertoireTimeLogger({ repertoire }: RepertoireTimeLoggerProps) {
    const api = useApi();
    const { user } = useAuth();
    const { requirements } = useRequirements(user?.dojoCohort ?? '', false);

    const latest = useRef({ api, user, requirements, repertoire });
    useEffect(() => {
        latest.current = { api, user, requirements, repertoire };
    });

    const task = repertoire.trainingPlan?.task;

    useEffect(() => {
        if (!task) {
            return;
        }

        const tracker = new EditTimeTracker(Date.now(), EDIT_TIME_IDLE_CUTOFF_SECONDS * 1000);
        let queue: Promise<unknown> = Promise.resolve();

        const log = async (minutes: number) => {
            const { api, user, requirements, repertoire } = latest.current;
            const cohort = user?.dojoCohort;
            const requirement = cohort && resolveSuggestionRequirement(task, cohort, requirements);
            if (!user || !cohort || !requirement) {
                return;
            }

            const progress = user.progress?.[requirement.id];
            const previousCount = getCurrentCount({ cohort, requirement, progress });
            const previousTime = progress?.minutesSpent?.[cohort] ?? 0;
            const isMinutes = requirement.scoreboardDisplay === ScoreboardDisplay.Minutes;

            try {
                await api.updateUserProgress({
                    cohort,
                    requirementId: requirement.id,
                    previousCount,
                    newCount: isMinutes ? previousTime + minutes : previousCount,
                    incrementalMinutesSpent: minutes,
                    date: null,
                    notes: `Repertoire editing: ${repertoire.name}`,
                });
                trackEvent(EventType.UpdateProgress, {
                    requirement_id: requirement.id,
                    requirement_name: requirement.name,
                    dojo_cohort: cohort,
                    incremental_minutes: minutes,
                    source: 'openings_editor',
                });
            } catch {
                // Keep the minutes so the next flush retries them.
                tracker.giveBack(minutes);
            }
        };

        const flush = (minimumMinutes: number) => {
            if (tracker.pendingMinutes < minimumMinutes) {
                return;
            }
            const minutes = tracker.takeMinutes();
            queue = queue.then(() => log(minutes));
        };

        const onInput = () => {
            if (document.visibilityState === 'visible') {
                tracker.activity(Date.now());
            }
        };

        const onVisibilityChange = () => {
            if (document.visibilityState === 'hidden') {
                tracker.pause();
                flush(1);
            }
        };

        const onPageHide = () => flush(1);

        INPUT_EVENTS.forEach((type) =>
            window.addEventListener(type, onInput, { passive: true, capture: true }),
        );
        document.addEventListener('visibilitychange', onVisibilityChange);
        window.addEventListener('pagehide', onPageHide);
        const interval = setInterval(() => flush(EDIT_TIME_FLUSH_MINUTES), FLUSH_CHECK_INTERVAL_MS);

        return () => {
            INPUT_EVENTS.forEach((type) => window.removeEventListener(type, onInput, true));
            document.removeEventListener('visibilitychange', onVisibilityChange);
            window.removeEventListener('pagehide', onPageHide);
            clearInterval(interval);
            flush(1);
        };
    }, [task]);

    return null;
}
