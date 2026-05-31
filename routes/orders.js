const express = require('express');
const db = require('../config/db');
const { authenticate, authorizeRoles } = require('../middleware/auth');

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
    quantity: Math.min(quantity, 99)
  }));
}

async function getOrderItems(orderIds) {
  if (orderIds.length === 0) {
    return new Map();
  }

  const items = await db.all(
    `SELECT * FROM order_items WHERE order_id IN (${placeholders(orderIds.length)}) ORDER BY id ASC`,
    orderIds
  );

  const itemsByOrder = new Map();

  items.forEach((item) => {
    if (!itemsByOrder.has(item.order_id)) {
      itemsByOrder.set(item.order_id, []);
    }

    itemsByOrder.get(item.order_id).push(item);
  });

  return itemsByOrder;
}

router.post('/', authenticate, async (req, res, next) => {
  try {
    const cartItems = normalizeCartItems(req.body.items);

    if (cartItems.length === 0) {
      return res.status(400).json({ message: 'Cart is empty' });
    }

    const order = await db.transaction(async (tx) => {
      const productIds = cartItems.map((item) => item.product_id);
      const products = await tx.all(
        `SELECT * FROM products WHERE id IN (${placeholders(productIds.length)})`,
        productIds
      );

      if (products.length !== cartItems.length) {
        const error = new Error('One or more cart products are unavailable');
        error.status = 400;
        throw error;
      }

      const productsById = new Map(products.map((product) => [product.id, product]));
      const orderItems = cartItems.map((item) => {
        const product = productsById.get(item.product_id);
        const price = Number(product.price);

        return {
          product_id: product.id,
          product_name: product.name,
          product_image_url: product.image_url,
          price,
          quantity: item.quantity,
          subtotal: Number((price * item.quantity).toFixed(2))
        };
      });

      const totalAmount = Number(
        orderItems.reduce((sum, item) => sum + item.subtotal, 0).toFixed(2)
      );

      const orderResult = await tx.run(
        'INSERT INTO orders (user_id, total_amount, status) VALUES (?, ?, ?)',
        [req.user.id, totalAmount, 'Pending']
      );

      for (const item of orderItems) {
        await tx.run(
          'INSERT INTO order_items (order_id, product_id, product_name, product_image_url, price, quantity) VALUES (?, ?, ?, ?, ?, ?)',
          [
            orderResult.id,
            item.product_id,
            item.product_name,
            item.product_image_url,
            item.price,
            item.quantity
          ]
        );
      }

      return {
        orderId: orderResult.id,
        totalAmount
      };
    });

    res.status(201).json({
      message: 'Order created successfully',
      orderId: order.orderId,
      totalAmount: order.totalAmount
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }

    next(error);
  }
});

router.get('/', authenticate, async (req, res, next) => {
  try {
    const orders = await db.all(
      'SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC',
      [req.user.id]
    );
    const itemsByOrder = await getOrderItems(orders.map((order) => order.id));

    res.json(
      orders.map((order) => ({
        ...order,
        items: itemsByOrder.get(order.id) || []
      }))
    );
  } catch (error) {
    next(error);
  }
});

router.get('/all', authenticate, authorizeRoles('admin'), async (req, res, next) => {
  try {
    const orders = await db.all(
      `SELECT orders.*, users.name AS customer_name, users.email AS customer_email
       FROM orders
       JOIN users ON users.id = orders.user_id
       ORDER BY orders.created_at DESC`
    );
    const itemsByOrder = await getOrderItems(orders.map((order) => order.id));

    res.json(
      orders.map((order) => ({
        ...order,
        items: itemsByOrder.get(order.id) || []
      }))
    );
  } catch (error) {
    next(error);
  }
});

router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const params = req.user.role === 'admin' ? [req.params.id] : [req.params.id, req.user.id];
    const sql =
      req.user.role === 'admin'
        ? `SELECT orders.*, users.name AS customer_name, users.email AS customer_email
           FROM orders
           JOIN users ON users.id = orders.user_id
           WHERE orders.id = ?`
        : 'SELECT * FROM orders WHERE id = ? AND user_id = ?';

    const orders = await db.all(sql, params);

    if (orders.length === 0) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const itemsByOrder = await getOrderItems([orders[0].id]);

    res.json({
      ...orders[0],
      items: itemsByOrder.get(orders[0].id) || []
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
