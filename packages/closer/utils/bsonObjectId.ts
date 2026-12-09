// require, not import: webpack would otherwise bundle bson.mjs, which uses top-level await.
const { ObjectId }: typeof import('bson') = require('bson');

export { ObjectId };
