'use strict';

import { DynamoDBClient } from '@aws-sdk/client-dynamodb';

export const dynamo = new DynamoDBClient({ region: 'us-east-1' });

/** Dynamo table for opening repertoires (`owner` + `id`). */
export const repertoiresTable = `${process.env.stage}-openings-repertoires`;

/** GSI for listing / summing move budgets by owner + color. */
export const ownerColorIndex = 'OwnerColorIndex';

/** Denormalized share index (`username` + `repertoireKey`). */
export const sharesTable = `${process.env.stage}-openings-shares`;

/** SRS cards keyed by repertoire (`pk` + `fen`). */
export const srsTable = `${process.env.stage}-openings-srs`;

/** Users table (subscription / entitlements lookups). */
export const USER_TABLE = `${process.env.stage}-users`;
