'use strict';

import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import {
    uploadWhatsNewImageRequestSchema,
    UploadWhatsNewImageResponse,
    WHATS_NEW_IMAGE_MAX_BYTES,
} from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import { v4 as uuidv4 } from 'uuid';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseBody,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { requireAdmin } from './database';

const s3 = new S3Client({ region: 'us-east-1' });

/** The public pictures bucket the thumbnails are stored in. */
const picturesBucket = process.env.picturesBucket;

const EXTENSIONS: Record<string, string> = {
    'image/webp': 'webp',
    'image/png': 'png',
    'image/jpeg': 'jpg',
};

/**
 * Uploads a What's New card thumbnail to the public pictures bucket under whats-new/.
 * The caller must be an admin. Returns the image's key; the frontend joins it to the
 * pictures bucket URL.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log("Upload What's New image, body length %d", event.body?.length ?? 0);
        await requireAdmin(requireUserInfo(event).username);
        const request = parseBody(event, uploadWhatsNewImageRequestSchema);

        const body = Buffer.from(request.data, 'base64');
        if (body.length === 0 || body.length > WHATS_NEW_IMAGE_MAX_BYTES) {
            throw new ApiError({
                statusCode: 400,
                publicMessage: 'Image must be smaller than 1 MB',
            });
        }

        const key = `whats-new/${uuidv4()}.${EXTENSIONS[request.contentType]}`;
        await s3.send(
            new PutObjectCommand({
                Bucket: picturesBucket,
                Key: key,
                Body: body,
                ContentType: request.contentType,
                CacheControl: 'public, max-age=31536000, immutable',
            }),
        );

        const response: UploadWhatsNewImageResponse = { key };
        return success(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
