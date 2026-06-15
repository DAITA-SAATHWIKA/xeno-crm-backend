import mongoose from 'mongoose';

const customerSchema = new mongoose.Schema({
  customerId: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  phone: { type: String },
  city: { type: String },
  age: { type: Number },
  gender: { type: String },
  signupDate: { type: Date, default: Date.now },
  
  // Computed fields for easier querying/segmentation
  totalSpend: { type: Number, default: 0 },
  orderCount: { type: Number, default: 0 },
  lastPurchaseDate: { type: Date },
  customerLifetimeValue: { type: Number, default: 0 },

  // New behavioral and engagement fields
  favoriteCategories: [{ type: String }],
  mostPurchasedCategory: { type: String, default: 'None' },
  mostPurchasedProducts: [{ type: String }],
  averageBasketValue: { type: Number, default: 0 },
  engagementScore: { type: Number, default: 0 },
  engagementLabel: { type: String, default: 'Low Engagement' },
  segmentExplanation: { type: String },

  // Purchase Intelligence enhancements
  favoriteCategory: { type: String, default: 'None' },
  mostPurchasedProduct: { type: String, default: 'None' },
  categoryDistribution: { type: Object, default: {} },
  interestTags: [{ type: String }]
}, { timestamps: true });

// Virtual field for days since last purchase
customerSchema.virtual('daysSinceLastPurchase').get(function() {
  if (!this.lastPurchaseDate) return null;
  const diffTime = Math.abs(new Date() - this.lastPurchaseDate);
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
});

// Ensure virtuals are included in toJSON
customerSchema.set('toJSON', { virtuals: true });

const Customer = mongoose.model('Customer', customerSchema);
export default Customer;
