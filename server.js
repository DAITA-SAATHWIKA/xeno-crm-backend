import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import connectDB from './config/db.js';
import customerRoutes from './routes/customers.js';
import campaignRoutes from './routes/campaigns.js';
import aiRoutes from './routes/ai.js';
import webhookRoutes from './routes/webhooks.js';

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

// Connect to MongoDB
connectDB();

// Routes
app.use('/api/customers', customerRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/webhooks', webhookRoutes);

app.get('/api/stats', async (req, res) => {
  try {
    const Customer = (await import('./models/Customer.js')).default;
    const Order = (await import('./models/Order.js')).default;
    const Communication = (await import('./models/Communication.js')).default;

    const totalCustomers = await Customer.countDocuments();
    const totalOrders = await Order.countDocuments();
    
    // Delivery stats
    const communications = await Communication.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);
    
    const rawStats = communications.reduce((acc, curr) => {
      acc[curr._id] = curr.count;
      return acc;
    }, {});

    const sentVal = rawStats['SENT'] || 0;
    const deliveredVal = rawStats['DELIVERED'] || 0;
    const failedVal = rawStats['FAILED'] || 0;
    const openedVal = rawStats['OPENED'] || 0;
    const clickedVal = rawStats['CLICKED'] || 0;
    const purchasedVal = rawStats['PURCHASED'] || 0;

    const stats = {
      SENT: sentVal + deliveredVal + failedVal + openedVal + clickedVal + purchasedVal,
      DELIVERED: deliveredVal + openedVal + clickedVal + purchasedVal,
      FAILED: failedVal,
      OPENED: openedVal + clickedVal + purchasedVal,
      CLICKED: clickedVal + purchasedVal,
      PURCHASED: purchasedVal
    };

    // Aggregate category revenue and counts
    const categoryStats = await Order.aggregate([
      { $group: { _id: '$category', revenue: { $sum: '$orderAmount' }, count: { $sum: 1 } } },
      { $sort: { revenue: -1 } }
    ]);

    // Aggregate top products by revenue and counts
    const productStats = await Order.aggregate([
      { $group: { _id: '$productName', category: { $first: '$category' }, revenue: { $sum: '$orderAmount' }, count: { $sum: 1 } } },
      { $sort: { revenue: -1 } },
      { $limit: 10 }
    ]);

    // Aggregate revenue by customer interest groups
    const interestStats = await Customer.aggregate([
      { $unwind: '$interestTags' },
      { $group: { _id: '$interestTags', revenue: { $sum: '$totalSpend' }, count: { $sum: 1 } } },
      { $sort: { revenue: -1 } }
    ]);

    res.json({
      totalCustomers,
      totalOrders,
      communicationStats: stats,
      categoryStats,
      productStats,
      interestStats
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
