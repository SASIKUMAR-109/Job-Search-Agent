import mongoose from 'mongoose';

const blockedCompanySchema = new mongoose.Schema(
  {
    companyKey: { type: String, required: true, unique: true, index: true },
    companyName: { type: String, required: true },
    reason: { type: String, required: true, trim: true },
    blockedAt: { type: Date, required: true, default: Date.now },
  },
  {
    timestamps: false,
    versionKey: false,
  }
);

export const BlockedCompany =
  mongoose.models.BlockedCompany ||
  mongoose.model('BlockedCompany', blockedCompanySchema);
