'use strict';

/** The name of the DynamoDB table holding the sale banner. */
export const saleBannerTable = process.env.stage + '-sale-banner';

/** The key of the one banner record. */
export const SALE_BANNER_ID = 'current';
