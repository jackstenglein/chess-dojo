import { HERO } from '../../content/hero';
import h from './hero.module.css';

/** Where each line points, as a fraction of the screen's height, and from which side. */
const CALLOUTS = [
    { side: 'right', y: 0.25 },
    { side: 'left', y: 0.504 },
    { side: 'right', y: 0.78 },
] as const;

/**
 * The three hero lines, placed around the display with a thin line to what they describe.
 * Use it as the display's `overlay`. `shown` is how many have appeared.
 */
export function Callouts({ shown, className }: { shown: number; className?: string }) {
    return (
        <ul className={`${h.callouts} ${className ?? ''}`}>
            {HERO.lines.map((line, index) => (
                <li
                    key={line}
                    className={h.callout}
                    data-side={CALLOUTS[index].side}
                    data-show={shown > index}
                    style={{ top: `${CALLOUTS[index].y * 100}%` }}
                >
                    <i aria-hidden />
                    <span>{line}</span>
                </li>
            ))}
        </ul>
    );
}

/** The same three lines as a plain list, where there is no room beside the display. */
export function LinesList({ shown, className }: { shown: number; className?: string }) {
    return (
        <ul className={`${h.linesList} ${className ?? ''}`}>
            {HERO.lines.map((line, index) => (
                <li key={line} data-show={shown > index}>
                    {line}
                </li>
            ))}
        </ul>
    );
}
