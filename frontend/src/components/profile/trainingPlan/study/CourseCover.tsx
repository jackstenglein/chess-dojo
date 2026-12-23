import { COURSE_KINDS } from '@jackstenglein/chess-dojo-common/src/database/course';
import { Box } from '@mui/material';
import { useState } from 'react';

/** Decorative cover beside the course name. Uploaded images fill the square from the center. */
export function CourseCover({
    src,
    kind,
    size,
}: {
    src?: string;
    kind?: string;
    size: number | { xs: number; sm?: number; md?: number };
}) {
    const [failedSrc, setFailedSrc] = useState<string>();
    const illustration = COURSE_KINDS.find((value) => value === kind) ?? 'course';
    const upload = src && src !== failedSrc;
    return (
        <Box
            component='img'
            alt=''
            crossOrigin='anonymous'
            src={upload ? src : `/static/course-covers/${illustration}.svg`}
            onError={upload ? () => setFailedSrc(src) : undefined}
            sx={{
                display: 'block',
                width: size,
                height: size,
                flexShrink: 0,
                objectFit: 'cover',
                borderRadius: 1,
            }}
        />
    );
}
