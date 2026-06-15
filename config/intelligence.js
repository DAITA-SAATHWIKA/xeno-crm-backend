import Customer from '../models/Customer.js';
import Order from '../models/Order.js';
import Communication from '../models/Communication.js';

export const recalculateCustomerIntelligence = async (customerId) => {
  const custOrders = await Order.find({ customerId }).sort({ orderDate: -1 });
  const custComms = await Communication.find({ customerId });
  const customer = await Customer.findById(customerId);
  if (!customer) return;

  const orderCount = custOrders.length;
  let totalSpend = 0;
  let lastPurchaseDate = null;

  const categoryCounts = {};
  const productCounts = {};

  custOrders.forEach(o => {
    totalSpend += o.orderAmount;
    if (!lastPurchaseDate || o.orderDate > lastPurchaseDate) {
      lastPurchaseDate = o.orderDate;
    }
    categoryCounts[o.category] = (categoryCounts[o.category] || 0) + 1;
    productCounts[o.productName] = (productCounts[o.productName] || 0) + 1;
  });

  const averageBasketValue = orderCount > 0 ? Math.round((totalSpend / orderCount) * 100) / 100 : 0;
  totalSpend = Math.round(totalSpend * 100) / 100;

  const sortedCategories = Object.keys(categoryCounts).sort((a, b) => categoryCounts[b] - categoryCounts[a]);
  const sortedProducts = Object.keys(productCounts).sort((a, b) => productCounts[b] - productCounts[a]);

  const favoriteCategories = sortedCategories;
  const mostPurchasedCategory = sortedCategories[0] || 'None';
  const favoriteCategory = mostPurchasedCategory;
  const mostPurchasedProducts = sortedProducts.slice(0, 3);
  const mostPurchasedProduct = sortedProducts[0] || 'None';

  // Category distribution percentage map
  const categoryDistribution = {};
  if (orderCount > 0) {
    Object.keys(categoryCounts).forEach(cat => {
      categoryDistribution[cat] = Math.round((categoryCounts[cat] / orderCount) * 100);
    });
  }

  // Interest tags mapping
  const interestTags = [];
  const tagMapping = {
    'Fashion': 'Fashion Customer',
    'Beauty': 'Beauty Shopper',
    'Electronics': 'Electronics Buyer',
    'Sports': 'Sports Enthusiast',
    'Home & Living': 'Home Decorator',
    'Coffee & Beverages': 'Coffee Lover'
  };

  Object.keys(categoryDistribution).forEach(cat => {
    if (categoryDistribution[cat] >= 20 && tagMapping[cat]) {
      interestTags.push(tagMapping[cat]);
    }
  });
  
  if (interestTags.length === 0 && tagMapping[mostPurchasedCategory]) {
    interestTags.push(tagMapping[mostPurchasedCategory]);
  }

  // Communication metrics
  let totalSent = 0;
  let totalOpened = 0;
  let totalClicked = 0;
  let totalPurchased = 0;

  custComms.forEach(comm => {
    totalSent++;
    if (['OPENED', 'CLICKED', 'PURCHASED'].includes(comm.status)) {
      totalOpened++;
    }
    if (['CLICKED', 'PURCHASED'].includes(comm.status)) {
      totalClicked++;
    }
    if (comm.status === 'PURCHASED') {
      totalPurchased++;
    }
  });

  let commScore = 0;
  if (totalSent > 0) {
    const openRate = totalOpened / totalSent;
    const clickRate = totalClicked / totalSent;
    const conversionRate = totalPurchased / totalSent;
    commScore = (openRate * 30) + (clickRate * 35) + (conversionRate * 35);
  }

  // Recency score
  let recencyScore = 0;
  let daysSinceLastPurchase = null;
  if (lastPurchaseDate) {
    daysSinceLastPurchase = Math.ceil(Math.abs(new Date() - lastPurchaseDate) / (1000 * 60 * 60 * 24));
    if (daysSinceLastPurchase <= 30) {
      recencyScore = 100;
    } else if (daysSinceLastPurchase <= 90) {
      recencyScore = 70;
    } else if (daysSinceLastPurchase <= 180) {
      recencyScore = 30;
    } else {
      recencyScore = 10;
    }
  }

  let engagementScore = 0;
  if (totalSent > 0) {
    engagementScore = Math.round(commScore * 0.7 + recencyScore * 0.3);
  } else {
    engagementScore = Math.round(recencyScore);
  }

  let engagementLabel = 'Medium Engagement';
  if (engagementScore < 40) {
    engagementLabel = 'Low Engagement';
  } else if (engagementScore >= 70) {
    engagementLabel = 'High Engagement';
  }

  let segmentName = 'Standard';
  if (totalSpend > 50000) segmentName = 'VIP';
  else if (orderCount >= 10) segmentName = 'Frequent';
  else if (daysSinceLastPurchase !== null && daysSinceLastPurchase > 180) segmentName = 'Churned';
  else if (daysSinceLastPurchase !== null && daysSinceLastPurchase > 90) segmentName = 'Inactive';
  else if (Math.abs(new Date() - customer.signupDate) / (1000 * 60 * 60 * 24) <= 30) segmentName = 'New';

  const segmentExplanation = getSegmentExplanation(
    { totalSpend, orderCount, mostPurchasedCategory },
    segmentName,
    daysSinceLastPurchase
  );

  customer.totalSpend = totalSpend;
  customer.orderCount = orderCount;
  customer.lastPurchaseDate = lastPurchaseDate;
  customer.customerLifetimeValue = totalSpend;
  customer.favoriteCategories = favoriteCategories;
  customer.mostPurchasedCategory = mostPurchasedCategory;
  customer.mostPurchasedProducts = mostPurchasedProducts;
  customer.averageBasketValue = averageBasketValue;
  customer.engagementScore = engagementScore;
  customer.engagementLabel = engagementLabel;
  customer.segmentExplanation = segmentExplanation;
  customer.favoriteCategory = favoriteCategory;
  customer.mostPurchasedProduct = mostPurchasedProduct;
  customer.categoryDistribution = categoryDistribution;
  customer.interestTags = interestTags;

  await customer.save();
};

const getSegmentExplanation = (customer, segmentName, daysSinceLastPurchase) => {
  const spendStr = `₹${Math.round(customer.totalSpend).toLocaleString()}`;
  const favCat = customer.mostPurchasedCategory !== 'None' ? customer.mostPurchasedCategory : 'various categories';
  if (segmentName === 'VIP') {
    return `VIP Customer: Primary category is ${favCat}, total spend is ${spendStr} (> ₹50,000) across ${customer.orderCount} orders.`;
  }
  if (segmentName === 'Frequent') {
    return `Frequent Buyer: Has placed ${customer.orderCount} orders with a total spend of ${spendStr}, primarily buying ${favCat}.`;
  }
  if (segmentName === 'Inactive') {
    return `Inactive: No purchase in the last ${daysSinceLastPurchase} days (previously spent ${spendStr} over ${customer.orderCount} orders).`;
  }
  if (segmentName === 'Churned') {
    return `Churned: No purchase in over 180 days (last purchase was ${daysSinceLastPurchase} days ago; total lifetime spend is ${spendStr}).`;
  }
  if (segmentName === 'New') {
    return `New Customer: Registered recently (last 30 days) and has placed ${customer.orderCount} order(s) spending ${spendStr}.`;
  }
  return `Standard Customer: Has spent ${spendStr} across ${customer.orderCount} orders, primarily in ${favCat}.`;
};
