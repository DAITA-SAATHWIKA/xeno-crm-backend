import mongoose from 'mongoose';
import { faker } from '@faker-js/faker';
import dotenv from 'dotenv';
import Customer from '../models/Customer.js';
import Order from '../models/Order.js';
import Campaign from '../models/Campaign.js';
import Communication from '../models/Communication.js';
import { recalculateCustomerIntelligence } from '../config/intelligence.js';

dotenv.config();

const NUM_CUSTOMERS = 1000;
const NUM_ORDERS = 5000;

const categories = ['Fashion', 'Beauty', 'Electronics', 'Sports', 'Home & Living', 'Coffee & Beverages'];
const productsByCategory = {
  'Fashion': ['Classic T-Shirt', 'Slim Fit Jeans', 'Summer Dress', 'Denim Jacket', 'Hoodie', 'Joggers', 'Leather Belt'],
  'Beauty': ['Face Serum', 'Hydrating Moisturizer', 'Matte Lipstick', 'Sunscreen SPF 50', 'Clay Mask', 'Shampoo', 'Perfume'],
  'Electronics': ['Wireless Earbuds', 'Smartphone', 'Smart Watch', 'Bluetooth Speaker', 'Charging Dock', 'Laptop Sleeve', 'Power Bank'],
  'Sports': ['Yoga Mat', 'Water Bottle', 'Dumbbells Set', 'Resistance Bands', 'Running Shorts', 'Running Shoes', 'Sports Socks'],
  'Home & Living': ['Scented Candle', 'Ceramic Vase', 'Throw Pillow', 'Wall Clock', 'Desk Lamp', 'Rug', 'Bed Sheets'],
  'Coffee & Beverages': ['Organic Honey', 'Premium Coffee Beans', 'Green Tea Pack', 'Assorted Nuts', 'Dark Chocolate', 'Espresso Blend', 'Chai Latte Mix']
};

const generatePreferences = () => {
  const shuffled = [...categories].sort(() => 0.5 - Math.random());
  const primary = shuffled[0];
  const secondary = shuffled[1];
  const tertiary = shuffled[2];

  const wPrimary = faker.number.float({ min: 0.7, max: 0.8 });
  const wSecondary = faker.number.float({ min: 0.15, max: 0.2 });
  
  return {
    categories: [primary, secondary, tertiary],
    weights: [wPrimary, wPrimary + wSecondary, 1.0]
  };
};

const getPreferredCategory = (prefs) => {
  const r = Math.random();
  if (r < prefs.weights[0]) return prefs.categories[0];
  if (r < prefs.weights[1]) return prefs.categories[1];
  return prefs.categories[2];
};

const simulateStatus = (channel) => {
  const rDelivery = Math.random();
  const rOpen = Math.random();
  const rClick = Math.random();
  const rPurchase = Math.random();

  let status = 'FAILED';
  let history = ['PENDING', 'SENT'];

  if (channel === 'Email') {
    if (rDelivery < 0.96) {
      status = 'DELIVERED';
      history.push('DELIVERED');
      if (rOpen < (0.35 / 0.96)) {
        status = 'OPENED';
        history.push('OPENED');
        if (rClick < (0.12 / 0.35)) {
          status = 'CLICKED';
          history.push('CLICKED');
          if (rPurchase < (0.02 / 0.12)) {
            status = 'PURCHASED';
            history.push('PURCHASED');
          }
        }
      }
    } else {
      status = 'FAILED';
      history.push('FAILED');
    }
  } else if (channel === 'SMS') {
    if (rDelivery < 0.93) {
      status = 'DELIVERED';
      history.push('DELIVERED');
      if (rOpen < (0.55 / 0.93)) {
        status = 'OPENED';
        history.push('OPENED');
        if (rClick < (0.08 / 0.55)) {
          status = 'CLICKED';
          history.push('CLICKED');
          if (rPurchase < (0.01 / 0.08)) {
            status = 'PURCHASED';
            history.push('PURCHASED');
          }
        }
      }
    } else {
      status = 'FAILED';
      history.push('FAILED');
    }
  } else if (channel === 'WhatsApp') {
    if (rDelivery < 0.98) {
      status = 'DELIVERED';
      history.push('DELIVERED');
      if (rOpen < (0.82 / 0.98)) {
        status = 'OPENED';
        history.push('OPENED');
        if (rClick < (0.28 / 0.82)) {
          status = 'CLICKED';
          history.push('CLICKED');
          if (rPurchase < (0.06 / 0.28)) {
            status = 'PURCHASED';
            history.push('PURCHASED');
          }
        }
      }
    } else {
      status = 'FAILED';
      history.push('FAILED');
    }
  }

  return { status, history };
};

const seedDatabase = async () => {
  try {
    if (!process.env.MONGODB_URI) {
      console.error('Error: MONGODB_URI env variable is not set.');
      process.exit(1);
    }

    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB for seeding...');

    // Ensure collections exist
    const collectionsToCreate = ['customers', 'orders', 'campaigns', 'communications'];
    const existingCollections = (await mongoose.connection.db.listCollections().toArray()).map(c => c.name);
    
    for (const coll of collectionsToCreate) {
      if (!existingCollections.includes(coll)) {
        await mongoose.connection.db.createCollection(coll);
        console.log(`Created collection: ${coll}`);
      }
    }

    // Clear existing data
    await Customer.deleteMany({});
    await Order.deleteMany({});
    await Campaign.deleteMany({});
    await Communication.deleteMany({});
    console.log('Cleared existing data.');

    // Generate 1000 customers with structured segments
    const customers = [];
    const emailsUsed = new Set();
    const customerIdsUsed = new Set();

    const generateUniqueEmail = (name) => {
      let email = faker.internet.email({ firstName: name.split(' ')[0] }).toLowerCase();
      let counter = 1;
      while (emailsUsed.has(email)) {
        email = `${email.split('@')[0]}${counter}@${email.split('@')[1]}`;
        counter++;
      }
      emailsUsed.add(email);
      return email;
    };

    const generateUniqueCustomerId = () => {
      let id = faker.string.uuid();
      while (customerIdsUsed.has(id)) {
        id = faker.string.uuid();
      }
      customerIdsUsed.add(id);
      return id;
    };

    console.log(`Generating ${NUM_CUSTOMERS} customers...`);
    for (let i = 0; i < NUM_CUSTOMERS; i++) {
      let signupDate;
      const name = faker.person.fullName();
      const email = generateUniqueEmail(name);
      const customerId = generateUniqueCustomerId();

      if (i < 60) {
        signupDate = faker.date.between({
          from: new Date(Date.now() - 3 * 365 * 24 * 60 * 60 * 1000),
          to: new Date(Date.now() - 180 * 24 * 60 * 60 * 1000)
        });
      } else if (i < 220) {
        signupDate = faker.date.between({
          from: new Date(Date.now() - 3 * 365 * 24 * 60 * 60 * 1000),
          to: new Date(Date.now() - 180 * 24 * 60 * 60 * 1000)
        });
      } else if (i < 340) {
        signupDate = faker.date.between({ 
          from: new Date(Date.now() - 2 * 365 * 24 * 60 * 60 * 1000), 
          to: new Date(Date.now() - 100 * 24 * 60 * 60 * 1000) 
        });
      } else if (i < 460) {
        signupDate = faker.date.between({
          from: new Date(Date.now() - 3 * 365 * 24 * 60 * 60 * 1000),
          to: new Date(Date.now() - 190 * 24 * 60 * 60 * 1000)
        });
      } else if (i < 580) {
        signupDate = faker.date.between({ 
          from: new Date(Date.now() - 25 * 24 * 60 * 60 * 1000), 
          to: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000) 
        });
      } else {
        signupDate = faker.date.between({
          from: new Date(Date.now() - 2 * 365 * 24 * 60 * 60 * 1000),
          to: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
        });
      }

      customers.push({
        customerId,
        name,
        email,
        phone: faker.phone.number(),
        city: faker.helpers.arrayElement(['Delhi', 'Mumbai', 'Bangalore', 'Kolkata', 'Chennai', 'Hyderabad', 'Pune', 'Ahmedabad', 'Jaipur', 'Lucknow']),
        age: faker.number.int({ min: 18, max: 75 }),
        gender: faker.helpers.arrayElement(['Male', 'Female', 'Other']),
        signupDate,
        totalSpend: 0,
        orderCount: 0,
        lastPurchaseDate: null,
        customerLifetimeValue: 0
      });
    }

    const insertedCustomers = await Customer.insertMany(customers);
    console.log('1000 Customers inserted.');

    // Generate exactly 5000 orders distributed to guarantee the profile segments
    const orders = [];
    console.log(`Generating exactly ${NUM_ORDERS} orders with natural preference distributions...`);

    for (let i = 0; i < insertedCustomers.length; i++) {
      const customer = insertedCustomers[i];
      let ordersToGenerate = 0;
      let isVIP = false;
      let isInactive = false;
      let isChurned = false;

      if (i < 60) {
        ordersToGenerate = 15;
        isVIP = true;
      } else if (i < 220) {
        ordersToGenerate = 12;
      } else if (i < 340) {
        ordersToGenerate = 2;
        isInactive = true;
      } else if (i < 460) {
        ordersToGenerate = 1;
        isChurned = true;
      } else if (i < 580) {
        ordersToGenerate = 1;
      } else {
        ordersToGenerate = (i - 580 < 20) ? 5 : 4;
      }

      const prefs = generatePreferences();

      for (let o = 0; o < ordersToGenerate; o++) {
        let orderDate;
        if (isInactive) {
          orderDate = faker.date.between({ 
            from: customer.signupDate, 
            to: new Date(Date.now() - 92 * 24 * 60 * 60 * 1000) 
          });
        } else if (isChurned) {
          orderDate = faker.date.between({ 
            from: customer.signupDate, 
            to: new Date(Date.now() - 182 * 24 * 60 * 60 * 1000) 
          });
        } else {
          orderDate = faker.date.between({ 
            from: customer.signupDate, 
            to: new Date() 
          });
        }

        let orderAmount;
        if (isVIP) {
          orderAmount = faker.number.float({ min: 3500, max: 8000, fractionDigits: 2 });
        } else {
          orderAmount = faker.number.float({ min: 100, max: 4000, fractionDigits: 2 });
        }

        const category = getPreferredCategory(prefs);
        const productName = faker.helpers.arrayElement(productsByCategory[category]);

        orders.push({
          orderId: faker.string.uuid(),
          customerId: customer._id,
          productName,
          category,
          orderAmount: Math.round(orderAmount * 100) / 100,
          orderDate
        });
      }
    }

    const insertedOrders = await Order.insertMany(orders);
    console.log('5000 Orders inserted.');

    // Seed sample campaigns and communications for immediate dashboard analytics
    console.log('Creating sample campaigns and communication records...');

    const vipCustomers = insertedCustomers.filter((_, idx) => idx < 60);
    const inactiveCustomers = insertedCustomers.filter((_, idx) => idx >= 220 && idx < 340);
    const recentCustomers = insertedCustomers.filter((_, idx) => idx >= 460 && idx < 580);

    const campaign1 = new Campaign({
      name: 'Summer VIP Exclusive Club Promotion',
      audienceCriteria: { totalSpend: { $gt: 50000 } },
      audienceSize: vipCustomers.length,
      channel: 'Email',
      messageTemplate: 'Hi {{name}}, as one of our VIP customers, we invite you to our exclusive Summer Sale! Enjoy up to 50% off.',
      status: 'Completed'
    });

    const campaign2 = new Campaign({
      name: 'We Miss You! Re-engagement Campaign',
      audienceCriteria: { lastPurchaseDate: { $lt: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) } },
      audienceSize: inactiveCustomers.length,
      channel: 'SMS',
      messageTemplate: 'Hey {{name}}, we haven\'t seen you in a while! Here\'s a flat 20% discount coupon to welcome you back.',
      status: 'Completed'
    });

    const campaign3 = new Campaign({
      name: 'New User Welcoming Campaign',
      audienceCriteria: { signupDate: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } },
      audienceSize: recentCustomers.length,
      channel: 'WhatsApp',
      messageTemplate: 'Hello {{name}}! Welcome to the family. Check out our bestselling products today.',
      status: 'Completed'
    });

    const insertedCampaigns = await Campaign.insertMany([campaign1, campaign2, campaign3]);
    console.log('3 Sample Campaigns created.');

    const communications = [];

    const makeCommHistory = (statuses, baseTime) => {
      return statuses.map((status, index) => ({
        status,
        timestamp: new Date(baseTime.getTime() + index * 60 * 1000)
      }));
    };

    // Campaign 1 (Email - 60 VIPs)
    vipCustomers.forEach(cust => {
      const baseTime = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);
      const simulation = simulateStatus('Email');
      communications.push({
        campaignId: insertedCampaigns[0]._id,
        customerId: cust._id,
        message: insertedCampaigns[0].messageTemplate.replace(/\{\{name\}\}/gi, cust.name),
        status: simulation.status,
        history: makeCommHistory(simulation.history, baseTime)
      });
    });

    // Campaign 2 (SMS - 120 Inactives)
    inactiveCustomers.forEach(cust => {
      const baseTime = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
      const simulation = simulateStatus('SMS');
      communications.push({
        campaignId: insertedCampaigns[1]._id,
        customerId: cust._id,
        message: insertedCampaigns[1].messageTemplate.replace(/\{\{name\}\}/gi, cust.name),
        status: simulation.status,
        history: makeCommHistory(simulation.history, baseTime)
      });
    });

    // Campaign 3 (WhatsApp - 120 Recents)
    recentCustomers.forEach(cust => {
      const baseTime = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000);
      const simulation = simulateStatus('WhatsApp');
      communications.push({
        campaignId: insertedCampaigns[2]._id,
        customerId: cust._id,
        message: insertedCampaigns[2].messageTemplate.replace(/\{\{name\}\}/gi, cust.name),
        status: simulation.status,
        history: makeCommHistory(simulation.history, baseTime)
      });
    });

    const insertedComms = await Communication.insertMany(communications);
    console.log(`Successfully created ${insertedComms.length} communication history records.`);

    // Run unified recalculator for all customers
    console.log('Calculating aggregate statistics and purchase intelligence across 1000 customers...');
    for (let i = 0; i < insertedCustomers.length; i++) {
      const customer = insertedCustomers[i];
      await recalculateCustomerIntelligence(customer._id);
    }
    console.log('Customer profiling and preferences calculation complete.');

    console.log('Seeding completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('Error seeding database:', error);
    process.exit(1);
  }
};

seedDatabase();
