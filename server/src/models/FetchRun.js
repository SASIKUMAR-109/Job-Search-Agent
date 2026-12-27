import mongoose from 'mongoose';

const sourceStatusSchema = new mongoose.Schema(
  {
    sourceKey: { type: String, required: true },
    provider: { type: String, required: true },
    label: { type: String, required: true },
    ok: { type: Boolean, required: true },
    fetchedCount: { type: Number, default: 0 },
    keptCount: { type: Number, default: 0 },
    error: { type: String, default: null },
  },
  { _id: false }
);

const fetchRunSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    startedAt: { type: Date, required: true },
    finishedAt: { type: Date, required: true },
    warnings: { type: [String], default: [] },
    sourceStatuses: { type: [sourceStatusSchema], default: [] },
    stats: {
      fetchedRawCount: { type: Number, default: 0 },
      uniqueJobsInBatch: { type: Number, default: 0 },
      duplicatesMerged: { type: Number, default: 0 },
      insertedCount: { type: Number, default: 0 },
      updatedCount: { type: Number, default: 0 },
      hiddenDisappearedCount: { type: Number, default: 0 },
      expiredRemoved: { type: Number, default: 0 },
      outdatedTitleRemoved: { type: Number, default: 0 },
      locationExcludedCount: { type: Number, default: 0 },
      nonSoftwareRemoved: { type: Number, default: 0 },
      experienceExcludedCount: { type: Number, default: 0 },
      activeTotalCount: { type: Number, default: 0 },
    },
  },
  {
    timestamps: false,
    versionKey: false,
  }
);

export const FetchRun =
  mongoose.models.FetchRun || mongoose.model('FetchRun', fetchRunSchema);
