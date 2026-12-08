// Senseis: COPY.md section 6. Lines 1, 4 and 6 are the site's own lines from /class, word for
// word; the others are cut from the /class bios. Nothing here says who leads which team.

import { CLASS_COVERS } from '../../class/content';

export type SenseiId = 'jesse' | 'friedel' | 'perelshteyn' | 'kostya' | 'tatev' | 'david';

const LIST: { id: SenseiId; title: 'GM' | 'IM'; name: string; line: string }[] = [
    {
        id: 'jesse',
        title: 'GM',
        name: 'Jesse Kraai',
        line: 'He became a GM in 2007 by consistently examining his games.',
    },
    {
        id: 'friedel',
        title: 'GM',
        name: 'Josh Friedel',
        line: 'Became a Grandmaster in 2008 and won the 2013 U.S. Open in a playoff.',
    },
    {
        id: 'perelshteyn',
        title: 'GM',
        name: 'Eugene Perelshteyn',
        line: 'Became a Grandmaster in 2006 and co-wrote Evaluate Like a Grandmaster.',
    },
    {
        id: 'kostya',
        title: 'IM',
        name: 'Kostya Kavutskiy',
        line: 'A coach for the United States at World Youth and Pan-American Championships.',
    },
    {
        id: 'tatev',
        title: 'IM',
        name: 'Tatev Abrahamyan',
        line: 'Part of the bronze-winning US team at the 2008 Olympiad.',
    },
    {
        id: 'david',
        title: 'IM',
        name: 'David Pruess',
        line: 'He helped design the Training Program to cross the 2500 barrier.',
    },
];

export const SENSEIS = {
    headline: 'Six senseis teach at ChessDojo',
    intro: 'Every one is a GM or IM, and Sensei Review includes all of their workshops.',
    /** Over a sensei's list of workshops. Not in COPY.md: v3 used the same word. */
    topicsLabel: 'Teaches',
    /** Names the control that opens the list, for screen readers. Not in COPY.md. */
    topicsButton: (fullName: string) => `What ${fullName} teaches`,
    /** What each sensei teaches: their workshops in the /class library (CLASS_COVERS). */
    senseis: LIST.map((sensei) => {
        const fullName = `${sensei.title} ${sensei.name}`;
        return {
            ...sensei,
            fullName,
            workshops: CLASS_COVERS.filter((cover) => cover.teacher === fullName).map(
                (cover) => cover.name,
            ),
        };
    }),
};
