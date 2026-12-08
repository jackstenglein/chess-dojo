'use client';

import { CSSProperties, Ref } from 'react';
import { COMPARISON, ComparisonRow, ComparisonSide } from '../../content/comparison';
import { ANCHORS } from '../../content/shared';
import { IconCheck } from '../../display/icons';
import { chunkDelay, DUR, EASES, useMedia, useReveal } from '../../motion';
import s from '../../page.module.css';
import { accent, kindVar } from '../../palette';
import { Section, SectionHeading, SectionProps } from '../../ui';
import c from './comparison.module.css';

/** Below this width each row stacks its two answers under the row label. */
const STACKED = '(max-width: 699px)';

const SIDES: ComparisonSide[] = ['privateCoaching', 'senseiReview'];

/**
 * When the outline starts to draw, in ms after the entrance starts: once the column is lit to
 * its last row, or once a stacked row's own answer is lit. The stylesheet times the lighting
 * (`--light`, `--at`).
 */
const OUTLINE_AT = { column: 1300, answer: 420 };

/** The dot that says which colour is Sensei Review's, beside its name. */
const SenseiDot = () => <i className={`${s.dot} ${c.kind}`} aria-hidden />;

/**
 * Draws the outlines inside `scope`, each once round, from nothing. Until its delay is over an
 * outline is not there at all, so it never shows before the column is lit.
 */
function drawOutlines(scope: HTMLElement | null, delay: number) {
    scope?.querySelectorAll<SVGRectElement>(`.${c.outline} rect`).forEach((rect) => {
        rect.animate?.(
            [
                { strokeDasharray: '1', strokeDashoffset: '1' },
                { strokeDasharray: '1', strokeDashoffset: '0' },
            ],
            { duration: DUR.slow, delay, easing: EASES.inOut, fill: 'backwards' },
        );
    });
}

/**
 * Private coaching against Sensei Review, as a table. The check marks the winner of a row and
 * the same is said in words for screen readers. Sensei Review's column is a raised surface in
 * its own colour (the blue /class gives the plan): its dot, its checks and its outline. The
 * outline goes round the whole column, also on the one row private coaching wins.
 *
 * Motion: one entrance, played by `useReveal` the first time the table scrolls into view. The
 * rows arrive, then the Sensei Review column lights up row by row, each check draws, and the
 * outline closes round the column. On phones a row is taller than the screen can show several
 * of, so each row plays by itself when it scrolls into view. The finished table is the resting
 * state: only a visitor with motion on who has not reached it yet sees it start.
 *
 * The table elements carry explicit roles because the stylesheet changes their `display`,
 * which makes some browsers drop the table semantics.
 */
export function Comparison({ ground }: SectionProps) {
    const stacked = useMedia(STACKED);
    const frame = useReveal<HTMLDivElement>({
        threshold: 0.4,
        onReveal: () => {
            if (!window.matchMedia(STACKED).matches) {
                drawOutlines(frame.current, OUTLINE_AT.column);
            }
        },
    });

    return (
        <Section id={ANCHORS.comparison} ground={ground}>
            <SectionHeading
                id={ANCHORS.comparison}
                title={COMPARISON.headline}
                intro={COMPARISON.intro}
            />
            {/* On a wide screen the whole table is one entrance; on a phone each row is. */}
            <div ref={frame} className={`${c.frame} ${stacked ? '' : c.scope}`}>
                <table role='table' className={c.table}>
                    <caption className={s.srOnly}>{COMPARISON.caption}</caption>
                    <thead role='rowgroup'>
                        <tr role='row'>
                            <td role='cell' />
                            {SIDES.map((side) => (
                                <th
                                    key={side}
                                    role='columnheader'
                                    scope='col'
                                    className={`${s.h3} ${c.columnName}`}
                                    data-side={side}
                                >
                                    {side === 'senseiReview' && <SenseiDot />}
                                    {COMPARISON.columns[side]}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody role='rowgroup'>
                        {COMPARISON.rows.map((row, index) =>
                            stacked ? (
                                <StackedRow key={row.label} row={row} index={index} />
                            ) : (
                                <Row key={row.label} row={row} index={index} />
                            ),
                        )}
                    </tbody>
                </table>
                <div className={c.column} aria-hidden>
                    <Outline />
                </div>
            </div>
            {COMPARISON.showRateFootnote && (
                <p className={`${s.body} ${c.footnote}`}>{COMPARISON.rateFootnote}</p>
            )}
        </Section>
    );
}

interface RowProps {
    row: ComparisonRow;
    index: number;
}

/** A row on a phone: its own entrance, with the outline round its Sensei Review answer. */
function StackedRow(props: RowProps) {
    const ref = useReveal<HTMLTableRowElement>({
        threshold: 0.3,
        onReveal: () => drawOutlines(ref.current, OUTLINE_AT.answer),
    });
    return <Row {...props} ref={ref} scope />;
}

function Row({
    row,
    index,
    ref,
    scope = false,
}: RowProps & { ref?: Ref<HTMLTableRowElement>; scope?: boolean }) {
    return (
        <tr
            ref={ref}
            role='row'
            className={`${c.row} ${scope ? c.scope : ''}`}
            // The row's turn in the table's entrance. A stacked row plays alone, at once.
            style={{ '--at-table': `${chunkDelay(index)}ms` } as CSSProperties}
        >
            <th role='rowheader' scope='row' className={c.rowLabel}>
                {row.label}
            </th>
            {SIDES.map((side) => {
                const wins = row.winner === side;
                return (
                    <td
                        key={side}
                        role='cell'
                        className={c.answer}
                        data-side={side}
                        data-wins={wins}
                        style={side === 'senseiReview' ? accent(kindVar('sensei')) : undefined}
                    >
                        {side === 'senseiReview' && <Outline />}
                        {/* On phones the header row is off screen, so each answer names its column. */}
                        <span className={c.answerColumn} aria-hidden>
                            {side === 'senseiReview' && <SenseiDot />}
                            {COMPARISON.columns[side]}
                        </span>
                        {wins && (
                            <i className={c.check} aria-hidden>
                                <IconCheck />
                            </i>
                        )}
                        <span className={c.answerText}>{row[side]}</span>
                        {wins && <span className={s.srOnly}> ({COMPARISON.winnerNote})</span>}
                    </td>
                );
            })}
        </tr>
    );
}

/**
 * Sensei Review's outline, as a stroke that fills its positioned parent. At rest it is a
 * plain stroke: the dash exists only while `drawOutlines` draws it.
 */
function Outline() {
    return (
        <svg className={c.outline} aria-hidden>
            <rect width='100%' height='100%' rx={14} pathLength={1} />
        </svg>
    );
}
