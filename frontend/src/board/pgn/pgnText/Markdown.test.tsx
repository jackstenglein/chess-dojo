import { PositionComment } from '@/database/game';
import { render, screen } from '@testing-library/react';
import { CSSProperties } from 'react';
import { describe, expect, it, vi } from 'vitest';
import InlinePositionComments from './InlinePositionComments';
import Markdown from './Markdown';

vi.mock('@/profile/Avatar', () => ({ default: () => null }));
vi.mock('../PgnBoard', () => ({ useChess: () => ({}) }));

const memberComment = {
    id: 'comment',
    owner: { username: 'member', displayName: 'Member' },
    content: 'Member comment',
} as PositionComment;

function renderComments(style: CSSProperties) {
    render(
        <div style={style}>
            <Markdown text={'# Plan\n\nPlan ahead\n\n- Trade queens'} />
            <Markdown inline text='Inline note' />
            <InlinePositionComments inline comments={[memberComment]} />
        </div>,
    );
    return [
        screen.getByText('Plan'),
        screen.getByText('Plan ahead'),
        screen.getByText('Inline note'),
        screen.getByText('Member comment'),
    ];
}

describe('comment typography', () => {
    it('applies the Reader font and line spacing to Markdown and member comments', () => {
        const comments = renderComments({
            '--reader-font': '"Reader Literata", serif',
            '--reader-line-height': 2.1,
        } as CSSProperties);
        expect(getComputedStyle(screen.getByRole('list')).fontFamily).toContain('Reader Literata');
        for (const comment of comments) {
            const style = getComputedStyle(comment);
            expect(style.fontFamily, comment.textContent).toContain('Reader Literata');
            expect(style.lineHeight, comment.textContent).toBe('2.1');
        }
    });

    it('keeps the theme font on other boards', () => {
        const comments = renderComments({ fontFamily: 'Roboto', lineHeight: 1.5 });
        for (const comment of comments) {
            const style = getComputedStyle(comment);
            expect(style.fontFamily, comment.textContent).toContain('Roboto');
            expect(style.fontFamily, comment.textContent).not.toContain('Reader');
            expect(style.lineHeight, comment.textContent).not.toBe('2.1');
        }
    });
});
