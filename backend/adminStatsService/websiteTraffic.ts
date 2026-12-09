import { auth } from '@googleapis/drive';
import {
    AdminTrafficDay,
    AdminWebsiteTraffic,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { z } from 'zod';

const REPORT_LIMIT = 100_000;
const credentialsSchema = z.object({
    propertyId: z.string().regex(/^\d+$/),
    client_email: z.string().min(1),
    private_key: z.string().min(1),
});
const valueSchema = z.object({ value: z.string() });
const reportSchema = z.object({
    rows: z
        .array(
            z.object({
                dimensionValues: z.array(valueSchema),
                metricValues: z.array(valueSchema),
            }),
        )
        .default([]),
    rowCount: z.number().optional(),
    metadata: z.object({ timeZone: z.string().optional() }).optional(),
});
const responseSchema = z.object({
    reports: z.tuple([reportSchema, reportSchema, reportSchema, reportSchema]),
});
type Report = z.infer<typeof reportSchema>;

function reportRequest(byChannel: boolean, checkout: boolean) {
    return {
        dateRanges: [{ startDate: '1095daysAgo', endDate: 'yesterday' }],
        dimensions: [
            { name: 'date' },
            ...(byChannel ? [{ name: 'sessionDefaultChannelGroup' }] : []),
        ],
        metrics: checkout ? [{ name: 'eventCount' }] : [{ name: 'sessions' }, { name: 'newUsers' }],
        ...(checkout && {
            dimensionFilter: {
                filter: {
                    fieldName: 'eventName',
                    stringFilter: { matchType: 'EXACT', value: 'begin_checkout' },
                },
            },
        }),
        limit: REPORT_LIMIT,
    };
}

/** Uses a separately reported property total, since distinct users can appear in multiple channels. */
export function parseWebsiteTraffic(value: unknown): AdminWebsiteTraffic | undefined {
    const { reports } = responseSchema.parse(value);
    const [totals, sources, checkoutTotals, checkoutSources] = reports;
    if (reports.some((report) => (report.rowCount ?? 0) > report.rows.length)) {
        throw new Error('GA4 traffic report was truncated');
    }
    const all = new Map<string, AdminTrafficDay>();
    const channels = new Map<string, Map<string, AdminTrafficDay>>();

    const apply = (report: Report, byChannel: boolean, checkout: boolean) => {
        for (const { dimensionValues, metricValues } of report.rows) {
            const rawDate = dimensionValues[0]?.value;
            if (!rawDate || !/^\d{8}$/.test(rawDate)) continue;
            const date = `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6)}`;
            const channel = dimensionValues[1]?.value;
            if (byChannel && !channel) continue;
            let days = all;
            if (byChannel && channel) {
                days = channels.get(channel) ?? new Map();
                channels.set(channel, days);
            }
            const day = days.get(date) ?? { date, sessions: 0, newUsers: 0, checkoutStarts: 0 };
            if (checkout) day.checkoutStarts = Number(metricValues[0]?.value ?? 0);
            else {
                day.sessions = Number(metricValues[0]?.value ?? 0);
                day.newUsers = Number(metricValues[1]?.value ?? 0);
            }
            days.set(date, day);
        }
    };
    apply(totals, false, false);
    apply(sources, true, false);
    apply(checkoutTotals, false, true);
    apply(checkoutSources, true, true);
    if (!all.size) return undefined;

    const sorted = (days: Map<string, AdminTrafficDay>) =>
        [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
    return {
        timeZone: totals.metadata?.timeZone,
        all: sorted(all),
        channels: Object.fromEntries(
            [...channels].map(([channel, days]) => [channel, sorted(days)]),
        ),
    };
}

export async function readWebsiteTraffic(secret: string): Promise<AdminWebsiteTraffic | undefined> {
    const { propertyId, client_email, private_key } = credentialsSchema.parse(JSON.parse(secret));
    const client = new auth.JWT({
        email: client_email,
        key: private_key,
        scopes: ['https://www.googleapis.com/auth/analytics.readonly'],
    });
    const property = `properties/${propertyId}`;
    const { data } = await client.request({
        url: `https://analyticsdata.googleapis.com/v1beta/${property}:batchRunReports`,
        method: 'POST',
        timeout: 15_000,
        data: {
            requests: [
                reportRequest(false, false),
                reportRequest(true, false),
                reportRequest(false, true),
                reportRequest(true, true),
            ],
        },
    });
    return parseWebsiteTraffic(data);
}
