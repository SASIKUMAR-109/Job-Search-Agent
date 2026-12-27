import mongoose from 'mongoose';

const profileSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    // Editable target skills list.
    skills: { type: [String], default: [] },
    // Optional name used ONLY locally to redact your name before sending resume text to Gemini.
    fullNameToRedact: { type: String, default: '' },
    // Metadata only — raw resume stays strictly on local disk inside gitignored server/data/.
    resumeFileName: { type: String, default: null },
    resumeUpdatedAt: { type: Date, default: null },
    profileHash: { type: String, default: null },
  },
  {
    timestamps: false,
    versionKey: false,
  }
);

export const Profile =
  mongoose.models.Profile || mongoose.model('Profile', profileSchema);
