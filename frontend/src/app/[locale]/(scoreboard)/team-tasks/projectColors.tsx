import { ProjectColor } from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { alpha, Box } from '@mui/material';

/** The colors of projects, picked to stand out on both light and dark backgrounds. */
export const PROJECT_COLOR_CODES: Record<ProjectColor, string> = {
    orange: '#f7941f',
    blue: '#4a90e2',
    green: '#4caf6a',
    purple: '#9b6ddb',
    red: '#e5575a',
    teal: '#26a69a',
    pink: '#e36aa8',
    yellow: '#d9b02c',
};

/** A background that fades from the color of a project. */
export function projectTint(color: ProjectColor): string {
    const code = PROJECT_COLOR_CODES[color];
    return `linear-gradient(135deg, ${alpha(code, 0.26)}, ${alpha(code, 0.06)} 70%)`;
}

/** A dot in the color of a project. */
export function ProjectDot({ color, size = 10 }: { color: ProjectColor; size?: number }) {
    return (
        <Box
            component='span'
            sx={{
                display: 'inline-block',
                flexShrink: 0,
                width: size,
                height: size,
                borderRadius: '50%',
                bgcolor: PROJECT_COLOR_CODES[color],
            }}
        />
    );
}
