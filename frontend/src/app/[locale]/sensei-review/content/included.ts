// Everything else a Sensei Review member gets, beyond the review calls (ticket 16).
//
// Every fact here is imported from /class's content (class/content.ts): the lines of the
// Workshops and Core offers, their value lines, the class covers and the library counts. The
// two pages can then never disagree. Only the headline, the lede and the pictures' text
// alternatives are written here, by COPY.md's rules. Kostya approves them before production.

import {
    CLASS_COVERS,
    CORE_OFFER,
    DOJO_CALENDAR,
    GAME_REVIEW_OFFER,
    LIBRARY,
    VALUE_FOOTNOTE,
    ValueItem,
    WORKSHOPS_OFFER,
} from '../../class/content';
import type { Kind } from '../palette';

/**
 * The line of a /class offer whose title matches. It fails loudly (and fails the page test)
 * if /class drops or renames the line, so this section never shows the wrong fact.
 */
function line(items: ValueItem[], title: RegExp): ValueItem {
    const found = items.find((item) => title.test(item.title));
    if (!found) {
        throw new Error(`class/content.ts has no offer line matching ${title}`);
    }
    return found;
}

const workshops = (title: RegExp) => line(WORKSHOPS_OFFER.items, title);
const core = (title: RegExp) => line(CORE_OFFER.items, title);

/** Which picture an item shows. The last three are close-ups of the training plan picture. */
export type PictureKey = 'classes' | 'library' | 'plan' | 'openings' | 'training' | 'cohort';

export interface IncludedItem {
    picture: PictureKey;
    title: string;
    description?: string;
    /** Further lines of the same offer, shown as a short ticked list. */
    also?: string[];
    /** What the line is worth, in /class's words. */
    value?: string;
}

export interface IncludedGroup {
    /** The plan the lines come from. It picks the meaning colour (palette.ts). */
    kind: Extract<Kind, 'workshop' | 'core'>;
    title: string;
    value?: string;
    items: IncludedItem[];
}

const everythingInWorkshops = line(GAME_REVIEW_OFFER.items, /everything in workshops/i);
const chessDojoCore = workshops(/chessdojo core/i);
const liveClasses = workshops(/live classes/i);
const library = workshops(/recorded courses/i);
const trainingPlan = core(/training plan/i);
const openingCourses = core(/opening courses/i);
const dojoRush = core(/dojo rush/i);
const cohort = core(/cohort/i);

/** The live classes of a week on the /class calendar, each with its cover. */
export const CLASS_TILES = DOJO_CALENDAR.filter((session) => session.kind === 'workshop').map(
    (session) => ({
        title: session.title,
        sensei: session.teacherName,
        coverUrl: session.coverUrl,
    }),
);

/** Every recorded course in the library, with its cover. */
export const LIBRARY_TILES = CLASS_COVERS.map((cover) => ({
    title: cover.name,
    coverUrl: cover.imageUrl,
}));

/** The plans the lines come from, in the order the page shows them. */
const GROUPS: IncludedGroup[] = [
    {
        kind: 'workshop',
        title: everythingInWorkshops.title,
        value: everythingInWorkshops.value,
        items: [
            {
                picture: 'classes',
                title: liveClasses.title,
                // The offer's own description lists one week's classes by name and goes
                // stale; the covers show them instead.
                also: [workshops(/homework/i).title, workshops(/discord channel/i).title],
            },
            {
                picture: 'library',
                title: library.title,
                description: library.description,
                value: library.value,
            },
        ],
    },
    {
        kind: 'core',
        title: chessDojoCore.title,
        value: chessDojoCore.value,
        items: [
            {
                picture: 'plan',
                title: trainingPlan.title,
                description: trainingPlan.description,
            },
            {
                picture: 'openings',
                title: openingCourses.title,
                description: openingCourses.description,
                value: openingCourses.value,
            },
            {
                picture: 'training',
                title: dojoRush.title,
                description: dojoRush.description,
            },
            {
                picture: 'cohort',
                title: cohort.title,
                description: cohort.description,
            },
        ],
    },
];

export const INCLUDED = {
    /** The section's anchor id. */
    anchor: 'included',
    headline: 'Everything else your plan includes',
    lede: 'Your review team comes with every live class, the recorded library and the full training plan.',
    groups: GROUPS,
    /** The date the shop prices behind the value lines were checked: /class's first sentence. */
    footnote: `${VALUE_FOOTNOTE.split('. ')[0]}.`,
    /** Text alternatives of the pictures. */
    pictures: {
        classes: `Covers of the live classes: ${CLASS_TILES.map((tile) => tile.title).join(', ')}`,
        library: `Covers of the ${LIBRARY.courses} recorded courses in the library`,
        plan: 'The ChessDojo training plan on a phone, with the tasks for today and a training heatmap',
        openings: 'A task in the training plan: spar your White repertoire for 30 minutes',
        training:
            'The training heatmap: hours worked each day, coloured by games, tactics, middlegames, endgames and openings',
        cohort: 'A member profile with its cohort, 1600-1700, and the Graduate button',
    } satisfies Record<PictureKey, string>,
};
