import { TimelineProvider, useTimelineContext } from '@/components/profile/activity/useTimeline';
import { useWindowSizeEffect } from '@/style/useWindowSizeEffect';
import { useCallback, useEffect, useState } from 'react';
import { Heatmap } from '../info/Heatmap';
import { getBlockSize, MIN_BLOCK_SIZE } from '../info/HeatmapCard';
import { DEFAULT_WORK_GOAL } from '../trainingPlan/workGoal';
import { heatmapMaxDate } from './reviewEnd';
import { SectionProps } from './section';

const endDateByPeriod: Record<string, string> = {
    '2025': '2025-12-31',
    '2024': '2024-12-22',
    '2023': '2024-12-25',
};

export function HeatmapSection({ review }: SectionProps) {
    return (
        <TimelineProvider owner={review.username}>
            <Section review={review} />
        </TimelineProvider>
    );
}

function Section({ review }: SectionProps) {
    const [blockSize, setBlockSize] = useState(MIN_BLOCK_SIZE);
    const { entries } = useTimelineContext();

    const resizeDialogBlocks = useCallback(() => {
        setBlockSize(getBlockSize());
    }, [setBlockSize]);

    useEffect(resizeDialogBlocks, [resizeDialogBlocks]);
    useWindowSizeEffect(resizeDialogBlocks);

    return (
        <Heatmap
            entries={entries}
            blockSize={blockSize}
            description={`in ${review.period}`}
            minDate={`${review.period}-01-01`}
            maxDate={heatmapMaxDate(review.period, endDateByPeriod, review)}
            workGoalHistory={[{ date: '', workGoal: DEFAULT_WORK_GOAL }]}
            slotProps={{
                weekdayLabelPaper: {
                    elevation: 0,
                },
            }}
        />
    );
}
