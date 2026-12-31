import { useAuth } from '@/auth/Auth';
import { useMediaQuery, type Theme } from '@mui/material';
import { useLocalStorage } from 'usehooks-ts';
import { z } from 'zod';

const MIN = 0;
const MAX = 100;
const MIDDLE = 50;
// The percentages keep both halves of the slider usable in a pane narrower than the text.
const NARROWEST = 'min(36ch, 80%)';
const COMFORTABLE = 'min(64ch, 90%)';

// Null means the default position.
const schema = z.number().min(MIN).max(MAX).nullable().catch(null);
const deserialize = (stored: string) => schema.parse(JSON.parse(stored));

/** The slider midpoint caps the text at 64ch. The maximum fills the pane. */
export function columnWidth(position: number) {
    return position <= MIDDLE
        ? `calc(${NARROWEST} + (${COMFORTABLE} - ${NARROWEST}) * ${position / MIDDLE})`
        : `calc(${COMFORTABLE} + (100% - ${COMFORTABLE}) * ${(position - MIDDLE) / (MAX - MIDDLE)})`;
}

/** The text width of the signed-in user, stored in this browser. */
export function useBookWidth() {
    const { user } = useAuth();
    const [stored, change] = useLocalStorage<number | null>(
        `study.bookWidth:${user?.username ?? ''}`,
        null,
        { deserializer: deserialize, initializeWithValue: false },
    );
    // A phone starts at full width.
    const tablet = useMediaQuery((theme: Theme) => theme.breakpoints.up('sm'));
    // An earlier slider stored fractions.
    const position = Math.round(stored ?? (tablet ? MIDDLE : MAX));
    return {
        position,
        css: columnWidth(position),
        change,
        reset: () => change(null),
    };
}
