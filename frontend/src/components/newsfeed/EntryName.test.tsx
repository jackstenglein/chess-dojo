import { CLASSICAL_GAMES_TASK_ID } from '@/components/profile/trainingPlan/suggestedTasks';
import { TimelineEntry } from '@/database/timeline';
import { renderWithIntl } from '@/i18n/intl.test';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { EntryName } from './CompactNewsfeedItem';

const classical = { requirementId: CLASSICAL_GAMES_TASK_ID, requirementName: 'Classical Games' };

afterEach(cleanup);

it.each([
    ['Played a Classical Game', { ...classical, previousCount: 3, newCount: 4 }],
    ['Played 2 Classical Games', { ...classical, previousCount: 3, newCount: 5 }],
    ['Classical Games', { ...classical, previousCount: 3, newCount: 3 }],
    ['Annotate Games', { requirementId: 'a', requirementName: 'Annotate Games' }],
])('shows %s', (name, entry) => {
    renderWithIntl(<EntryName entry={entry as TimelineEntry} />);
    expect(screen.getByText(name)).toBeInTheDocument();
});
