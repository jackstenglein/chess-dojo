'use strict';

import { GetItemCommand, PutItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import { CompleteOpeningSessionSchema } from '@jackstenglein/chess-dojo-common/src/openings/api';
import {
    OpeningSrsCardSchema,
    srsPartitionKey,
} from '@jackstenglein/chess-dojo-common/src/openings/database';
import { defaultSrsModule } from '@jackstenglein/chess-dojo-common/src/openings/srs';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    errToApiGatewayProxyResultV2,
    parseBody,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { UpdateItemBuilder, attributeExists } from '../directoryService/database';
import { dynamo, getUser, srsTable, USER_TABLE } from './database';

/**
 * Completes a drill/cover/practice session: optional SRS reviews + progress credit.
 * Updates requirement count and minutesSpent so unitScore advances.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { username } = requireUserInfo(event);
        const request = parseBody(event, CompleteOpeningSessionSchema);
        const now = new Date();

        for (const item of request.srsReviews ?? []) {
            const pk = srsPartitionKey(item.repertoireOwner, item.repertoireId);
            const existing = await dynamo.send(
                new GetItemCommand({
                    TableName: srsTable,
                    Key: { pk: { S: pk }, fen: { S: item.fen } },
                }),
            );
            const card = existing.Item
                ? OpeningSrsCardSchema.parse(unmarshall(existing.Item))
                : defaultSrsModule.createCard({ pk, fen: item.fen, now });
            const next = defaultSrsModule.schedule(card, item.rating, now);
            await dynamo.send(
                new PutItemCommand({
                    TableName: srsTable,
                    Item: marshall(next, { removeUndefinedValues: true }),
                }),
            );
        }

        let user = await getUser(username);

        if (request.requirementId) {
            const progress = { ...(user.progress ?? {}) };
            const current = progress[request.requirementId] ?? {
                requirementId: request.requirementId,
                counts: {},
                minutesSpent: 0,
            };
            const cohortCount = current.counts?.[request.cohort] ?? 0;
            const increment = request.countIncrement ?? 1;
            progress[request.requirementId] = {
                ...current,
                requirementId: request.requirementId,
                counts: {
                    ...(current.counts ?? {}),
                    [request.cohort]: cohortCount + increment,
                },
                minutesSpent: (current.minutesSpent ?? 0) + request.minutesSpent,
            };

            const nextMinutes = (user.minutesSpent ?? 0) + request.minutesSpent;
            await dynamo.send(
                new UpdateItemBuilder()
                    .key('username', username)
                    .set('progress', progress)
                    .set('minutesSpent', nextMinutes)
                    .condition(attributeExists('username'))
                    .table(USER_TABLE)
                    .build(),
            );
            user = await getUser(username);
        } else if (request.minutesSpent > 0) {
            const nextMinutes = (user.minutesSpent ?? 0) + request.minutesSpent;
            await dynamo.send(
                new UpdateItemBuilder()
                    .key('username', username)
                    .set('minutesSpent', nextMinutes)
                    .condition(attributeExists('username'))
                    .table(USER_TABLE)
                    .build(),
            );
            user = await getUser(username);
        }

        return success({ user });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
