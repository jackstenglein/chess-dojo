import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { CourseCover } from './CourseCover';

afterEach(cleanup);

it.each(['games', 'opening', 'middlegame', 'endgame', 'tactics', 'lesson', 'unknown', undefined])(
    'uses the course illustration for %s when there is no cover',
    (kind) => {
        render(<CourseCover kind={kind} size={48} />);
        const file = !kind || kind === 'unknown' ? 'course' : kind;
        expect(screen.getByAltText('')).toHaveAttribute('src', `/static/course-covers/${file}.svg`);
    },
);

it('displays the upload, falls back on a failed image and retries a replacement', () => {
    const { rerender } = render(<CourseCover kind='games' src='/v1.webp' size={48} />);
    const image = screen.getByAltText('');
    expect(image).toHaveAttribute('src', '/v1.webp');
    expect(image).toHaveAttribute('crossorigin', 'anonymous');
    fireEvent.error(image);
    expect(image).toHaveAttribute('src', '/static/course-covers/games.svg');
    rerender(<CourseCover kind='games' src='/v2.webp' size={48} />);
    expect(image).toHaveAttribute('src', '/v2.webp');
});
