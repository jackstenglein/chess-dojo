'use client';

import { getCourseReviews } from '@/api/courseReviewApi';
import { getDemoCourseReviews, isCourseReviewDemo } from '@/api/courseReviewDemo';
import { Link, Rating, Stack, Typography } from '@mui/material';
import { useEffect, useState } from 'react';

/** The id of the reviews section on a course page, which `invite` links to. */
export const COURSE_REVIEWS_ID = 'course-reviews';

/**
 * Public rating summary shared by every course card, including workshops. With `invite` (used on
 * the course pages) it also shows empty stars when there are no ratings yet, and a link down to
 * the reviews section to rate the course.
 */
export default function CourseRatingSummary({
    type,
    id,
    invite = false,
}: {
    type: string;
    id: string;
    invite?: boolean;
}) {
    const [summary, setSummary] = useState<{ average: number; count: number }>();

    useEffect(() => {
        let active = true;
        setSummary(undefined);
        const load = isCourseReviewDemo ? getDemoCourseReviews : getCourseReviews;
        load('', type, id)
            .then(({ reviews }) => {
                if (!active) return;
                setSummary({
                    average: reviews.length
                        ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length
                        : 0,
                    count: reviews.length,
                });
            })
            .catch(() => {
                if (active) setSummary(invite ? { average: 0, count: 0 } : undefined);
            });
        return () => {
            active = false;
        };
    }, [type, id, invite]);

    if (!summary || (!summary.count && !invite)) return null;

    return (
        <Stack
            direction='row'
            spacing={1}
            useFlexGap
            sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 1.5 }}
        >
            <Rating
                value={summary.average}
                precision={0.1}
                readOnly
                size='small'
                aria-label={
                    summary.count
                        ? `${summary.average.toFixed(1)} out of 5 stars`
                        : 'No ratings yet'
                }
            />
            <Typography variant='body2' color='text.secondary'>
                {summary.count
                    ? `${summary.average.toFixed(1)} / 5 · ${summary.count} ${summary.count === 1 ? 'rating' : 'ratings'}`
                    : 'No ratings yet'}
            </Typography>
            {invite && (
                <Link href={`#${COURSE_REVIEWS_ID}`} variant='body2'>
                    Rate this course
                </Link>
            )}
        </Stack>
    );
}
