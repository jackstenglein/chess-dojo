export type PostmortemCardFormat = 'story' | 'post';

export function postmortemCardFileName(period: string, format: PostmortemCardFormat): string {
    return `chessdojo-postmortem-${period}-${format}.png`;
}
