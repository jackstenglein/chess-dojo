import { PutItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';
import { tacticsRunSchema } from '@jackstenglein/chess-dojo-common/src/lead/tactics';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import { errToApiGatewayProxyResultV2, parseEvent, success } from '../directoryService/api';
import { dynamo } from '../directoryService/database';

const leadTable = `${process.env.stage}-leads`;

/** The lead table's hash key for runs of the /tactics test. */
export const TACTICS_RUN_HASH = 'TACTICS_RUN';

/**
 * Saves a finished run of the /tactics test: the test, the rating shown and every
 * answer, with the visitor's id. Runs have no email; a visitor who asks for the guide
 * sends the same id with it, which links their runs to the email. The run id is the
 * range key, so a run sent twice is stored once.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const run = parseEvent(event, tacticsRunSchema);
        const solved = run.answers.filter((answer) => answer.solved).length;
        await dynamo.send(
            new PutItemCommand({
                TableName: leadTable,
                Item: marshall(
                    {
                        hash: TACTICS_RUN_HASH,
                        range: run.runId,
                        createdAt: new Date().toISOString(),
                        ...run,
                        solved,
                        total: run.answers.length,
                    },
                    { removeUndefinedValues: true },
                ),
            }),
        );
        return success({});
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
