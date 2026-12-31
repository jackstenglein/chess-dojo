'use client';

import {
    isCourseSourceUrl,
    normalizeCourseAbout,
    type CourseAboutField,
    type CourseAbout as CourseAboutFields,
} from '@jackstenglein/chess-dojo-common/src/database/course';
import { Box, Link, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';

export function courseAboutFields(stored?: CourseAboutFields) {
    return (normalizeCourseAbout(stored) ?? []).filter((field) => {
        if (field.hidden) return false;
        switch (field.key) {
            case 'introduction':
            case 'whenToCheck':
                return Boolean(field.text?.trim());
            case 'steps':
                return !!field.steps?.length;
            case 'outcomes':
                return !!field.outcomes?.length;
            case 'references':
                return !!field.references?.length;
        }
    });
}

export function CourseTeachingNotes({
    fields,
    columns = false,
}: {
    fields: CourseAboutField[];
    columns?: boolean;
}) {
    const t = useTranslations('study.courseSettings.about.titles');
    return (
        <Box
            sx={
                columns
                    ? {
                          display: 'grid',
                          gridTemplateColumns: { md: 'repeat(auto-fit, minmax(220px, 1fr))' },
                          columnGap: 5,
                          rowGap: 2.5,
                          overflowWrap: 'anywhere',
                      }
                    : {
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 1.75,
                          overflowWrap: 'anywhere',
                          maxWidth: '70ch',
                      }
            }
        >
            {fields.map((field) => {
                const title = field.title || t(field.key);
                return (
                    <Box key={field.key}>
                        <Typography
                            component='h3'
                            variant='body2'
                            sx={{ fontWeight: 650, mb: 0.4 }}
                        >
                            {title}
                        </Typography>
                        {field.key === 'introduction' || field.key === 'whenToCheck' ? (
                            <Typography variant='body2' sx={{ whiteSpace: 'pre-line' }}>
                                {field.text}
                            </Typography>
                        ) : field.key === 'references' ? (
                            <Stack
                                component='ul'
                                spacing={0.25}
                                sx={{ fontSize: '0.875rem', m: 0, pl: 2.5 }}
                            >
                                {field.references?.map(({ label, url }, i) => (
                                    <li key={i}>
                                        {url && isCourseSourceUrl(url) ? (
                                            <Link
                                                href={url}
                                                target='_blank'
                                                rel='noopener noreferrer'
                                            >
                                                {label}
                                            </Link>
                                        ) : (
                                            label
                                        )}
                                    </li>
                                ))}
                            </Stack>
                        ) : (
                            <Box
                                component={field.key === 'steps' ? 'ol' : 'ul'}
                                sx={{ fontSize: '0.875rem', m: 0, pl: 2.5, lineHeight: 1.55 }}
                            >
                                {(field.key === 'steps' ? field.steps : field.outcomes)?.map(
                                    (point, i) => (
                                        <li key={i}>{point}</li>
                                    ),
                                )}
                            </Box>
                        )}
                    </Box>
                );
            })}
        </Box>
    );
}

/** A course with no readable chapters can still have an authored introduction. */
export function CourseAbout({ about }: { about?: CourseAboutFields }) {
    const t = useTranslations('study.courseSettings.about');
    const fields = courseAboutFields(about);
    if (!fields.length) return null;
    return (
        <Stack component='section' spacing={2} sx={{ mt: 2 }}>
            <Typography component='h2' variant='h6'>
                {t('title')}
            </Typography>
            <CourseTeachingNotes fields={fields} />
        </Stack>
    );
}
