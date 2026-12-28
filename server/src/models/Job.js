import mongoose from 'mongoose';

const sourceEntrySchema = new mongoose.Schema(
  {
    sourceKey: { type: String, required: true },
    provider: {
      type: String,
      required: true,
      enum: ['himalayas', 'remoteok', 'greenhouse', 'lever', 'ashby'],
    },
    label: { type: String, required: true },
    sourceJobId: { type: String, required: true },
    jobUrl: { type: String, required: true },
    applyUrl: { type: String, required: true },
    lastSeenAt: { type: Date, required: true },
    active: { type: Boolean, default: true },
  },
  { _id: false }
);

const jobSchema = new mongoose.Schema(
  {
    dedupeKey: { type: String, required: true, unique: true, index: true },
    crossDedupeKey: { type: String, required: true, index: true },
    title: { type: String, required: true },
    companyName: { type: String, required: true },
    companyKey: { type: String, required: true, index: true },
    companyLogo: { type: String, default: null },
    locationLabel: { type: String, required: true },
    locationKey: { type: String, required: true },
    locationRestrictions: { type: [String], default: [] },
    isIndiaSpecific: { type: Boolean, default: false, index: true },
    employmentType: { type: String, default: null },
    seniority: { type: [String], default: [] },
    matchedRoles: { type: [String], default: [], index: true },
    // Concise plain-text summary preserving requirements/qualifications sections for Gemini scoring.
    descriptionSnippet: { type: String, default: '' },

    // Original publish date when provided by the source (never an updated_at date).
    publishedAt: { type: Date, default: null },
    // When this job was first discovered by our agent (preserved across re-fetches).
    firstSeenAt: { type: Date, required: true },
    // publishedAt if available, otherwise firstSeenAt (used for Today / This week / This month filter).
    effectiveDate: { type: Date, required: true, index: true },
    dateIsFirstSeen: { type: Boolean, default: false },
    // Updated whenever any source feed still lists this opening.
    lastSeenAt: { type: Date, required: true, index: true },
    expiryDate: { type: Date, default: null },

    // Primary apply/source URLs (always preserved unchanged from source APIs).
    applicationLink: { type: String, required: true },
    primaryProvider: {
      type: String,
      required: true,
      enum: ['himalayas', 'remoteok', 'greenhouse', 'lever', 'ashby'],
      index: true,
    },
    sources: { type: [sourceEntrySchema], default: [] },

    // Phase 1 classification & warning flags.
    tier: {
      type: String,
      enum: ['intern', 'fresher', 'entry', 'mixed-entry', 'other', 'senior'],
      required: true,
    },
    priorityRank: { type: Number, required: true, index: true },
    levelLabel: { type: String, required: true },
    isPreferredLevel: { type: Boolean, default: false, index: true },
    isSeniorTitle: { type: Boolean, default: false },
    isIntern: { type: Boolean, default: false },
    isFresher: { type: Boolean, default: false },
    checkBeforeApplying: { type: Boolean, default: false },
    cautionReasons: { type: [String], default: [] },

    // Phase 3 Gemini match scoring fields.
    matchScore: { type: Number, default: null, min: 0, max: 100, index: true },
    matchReason: { type: String, default: null },
    scoredProfileHash: { type: String, default: null, index: true },
    scoredAt: { type: Date, default: null },

    // Phase 4 email tracking — set ONLY after summary email succeeds.
    emailedAt: { type: Date, default: null, index: true },

    // Hidden only when the source(s) listing this job succeeded and no longer returned it.
    isActive: { type: Boolean, default: true, index: true },
  },
  {
    timestamps: false,
    versionKey: false,
  }
);

jobSchema.index({ 'sources.sourceKey': 1, 'sources.sourceJobId': 1 });
jobSchema.index({ isActive: 1, effectiveDate: -1 });
jobSchema.index({ isActive: 1, priorityRank: 1, effectiveDate: -1 });
jobSchema.index({ isActive: 1, matchScore: -1, priorityRank: 1, effectiveDate: -1 });
jobSchema.index({ isActive: 1, isPreferredLevel: 1, emailedAt: 1 });

export const Job = mongoose.models.Job || mongoose.model('Job', jobSchema);
