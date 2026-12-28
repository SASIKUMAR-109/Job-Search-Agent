import mongoose from 'mongoose';

const profileSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    // Editable target skills list.
    skills: { type: [String], default: [] },
    // Optional name used locally to redact your name before saving/sending resume text.
    fullNameToRedact: { type: String, default: '' },
    // Stores ONLY the already-redacted resume text (no name, email, phone, address, or links)
    // so Vercel and GitHub Actions can score jobs without reading a local resume file.
    sanitizedResumeText: { type: String, default: '' },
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
