import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Runner } from './Runner';

describe('Runner', () => {
    afterEach(cleanup);

    it('plays again on the first press and moves the story on with the next', () => {
        const onPress = vi.fn();
        const onNext = vi.fn();
        render(
            <Runner
                pace='fast'
                reduced={false}
                again='Play it again'
                onPress={onPress}
                onNext={onNext}
            />,
        );
        const runner = screen.getByRole('button', { name: 'Play it again' });
        fireEvent.click(runner);
        expect(onPress).toHaveBeenCalledTimes(1);
        expect(onNext).not.toHaveBeenCalled();
        fireEvent.click(runner);
        expect(onPress).toHaveBeenCalledTimes(1);
        expect(onNext).toHaveBeenCalledTimes(1);
    });

    it('moves on at once when motion is reduced', () => {
        const onNext = vi.fn();
        render(
            <Runner pace='slow' reduced again='Play it again' onPress={vi.fn()} onNext={onNext} />,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Play it again' }));
        expect(onNext).toHaveBeenCalledTimes(1);
    });
});
