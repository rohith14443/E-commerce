const express = require('express');
const db = require('../config/db');

const router = express.Router();

function placeholders(count) {
  return Array(count).fill('?').join(', ');
}

function normalizeCartItems(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  const quantitiesByProduct = new Map();

  items.forEach((item) => {
    const productId = Number(item.product_id || item.id);
    const quantity = Math.max(1, Number(item.quantity || 1));

    if (Number.isInteger(productId) && productId > 0 && Number.isFinite(quantity)) {
      quantitiesByProduct.set(productId, (quantitiesByProduct.get(productId) || 0) + quantity);
    }
  });

  return Array.from(quantitiesByProduct, ([product_id, quantity]) => ({
    product_id,
    quantity
  }));
}

async function buildCartSummary(items) {
  const normalizedItems = normalizeCartItems(items);

  if (normalizedItems.length === 0) {
    return {
      items: [],
      total: 0
    };
  }

  const productIds = normalizedItems.map((item) => item.product_id);
  const products = await db.all(
    `SELECT * FROM products WHERE id IN (${placeholders(productIds.length)})`,
    productIds
  );
  const productsById = new Map(products.map((product) => [product.id, product]));

  const cartItems = normalizedItems
    .map((item) => {
      const product = productsById.get(item.product_id);

      if (!product) {
        return null;
      }

      const quantity = Math.min(item.quantity, 99);
      const subtotal = Number((Number(product.price) * quantity).toFixed(2));

      return {
        product_id: product.id,
        name: product.name,
        price: Number(product.price),
        description: product.description,
        image_url: product.image_url,
        quantity,
        subtotal
      };
    })
    .filter(Boolean);

  const total = Number(
    cartItems.reduce((sum, item) => sum + item.subtotal, 0).toFixed(2)
  );

  return {
    items: cartItems,
    total
  };
}

router.post('/summary', async (req, res, next) => {
  try {
    res.json(await buildCartSummary(req.body.items));
  } catch (error) {
    next(error);
  }
});

router.post('/items', async (req, res, next) => {
  try {
    const productId = Number(req.body.product_id);
    const quantity = Math.max(1, Number(req.body.quantity || 1));

    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({ message: 'A valid product ID is required' });
    }

    const summary = await buildCartSummary([{ product_id: productId, quantity }]);

    if (summary.items.length === 0) {
      return res.status(404).json({ message: 'Product not found' });
    }

    res.status(201).json({
      message: 'Product can be added to cart',
      item: summary.items[0]
    });
  } catch (error) {
    next(error);
  }
});

router.put('/items/:productId', async (req, res, next) => {
  try {
    const quantity = Math.max(1, Number(req.body.quantity || 1));
    const summary = await buildCartSummary([
      {
        product_id: Number(req.params.productId),
        quantity
      }
    ]);

    if (summary.items.length === 0) {
      return res.status(404).json({ message: 'Product not found' });
    }

    res.json({
      message: 'Cart item quantity updated',
      item: summary.items[0]
    });
  } catch (error) {
    next(error);
  }
});

router.delete('/items/:productId', (req, res) => {
  res.json({
    message: 'Cart item removed',
    product_id: Number(req.params.productId)
  });
});

module.exports = router;
