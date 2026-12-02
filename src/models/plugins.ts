import type { Schema } from 'mongoose'

/**
 * Server-side query timeout for every query/aggregation on a schema, so one slow
 * operation can't hold a serverless function (and a pooled connection) indefinitely.
 */
const MS = Number(process.env.MONGODB_QUERY_TIMEOUT_MS) || 8000
const QUERY_OPS = [
  'find', 'findOne', 'countDocuments', 'estimatedDocumentCount', 'distinct',
  'findOneAndUpdate', 'findOneAndDelete', 'updateOne', 'updateMany', 'deleteOne', 'deleteMany',
] as const

export function queryTimeout(schema: Schema) {
  for (const op of QUERY_OPS) {
    schema.pre(op, function () {
      if (this.getOptions().maxTimeMS == null) this.maxTimeMS(MS)
    })
  }
  schema.pre('aggregate', function () {
    if (this.options.maxTimeMS == null) this.option({ maxTimeMS: MS })
  })
}
