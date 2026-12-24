/**
 * The colors of Dojo Wrapped and the postmortem page, from the ChessDojo design system.
 * The story, the page and the saved image's canvas read the same values.
 */
export const DOJO = {
    /** The ground of every slide, page and image. */
    ink: '#08080f',
    /** Text and shapes on orange. */
    onOrange: '#0b0b12',
    hairline: 'rgba(255, 255, 255, 0.13)',
    outline: 'rgba(255, 255, 255, 0.5)',
    white: '#ffffff',
    /** Reading text. Never on blue or on a photo. */
    muted: '#b9bdc9',
    /** The main button, big numbers, one phrase of a headline and the selected state. */
    orange: '#f7941f',
    orangeHover: '#ffa63f',
    blue: '#1875ee',
    blueEnd: '#4690f1',
} as const;

/** The one blue ground of the story. Text on it is white and 24px or larger. */
export const BLUE_BAND = `linear-gradient(90deg, ${DOJO.blue}, ${DOJO.blueEnd})`;

/** Ink over a photo, so white text reads. */
export const PHOTO_INK = 'linear-gradient(180deg, rgba(8, 8, 15, 0.62), rgba(8, 8, 15, 0.9))';
