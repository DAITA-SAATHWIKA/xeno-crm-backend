import mongoose from 'mongoose';

const campaignSchema = new mongoose.Schema({
  name: { type: String, required: true },
  audienceCriteria: { type: Object }, // Stores the criteria used to segment
  audienceSize: { type: Number, default: 0 },
  channel: { type: String, enum: ['Email', 'SMS', 'WhatsApp', 'RCS'], required: true },
  messageTemplate: { type: String, required: true },
  status: { type: String, enum: ['Draft', 'Scheduled', 'Sending', 'Completed'], default: 'Draft' },
}, { timestamps: true });

const Campaign = mongoose.model('Campaign', campaignSchema);
export default Campaign;
