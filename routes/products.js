const express = require('express');
const db = require('../config/db');
const { authenticate, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

function validateProduct(data) {
  const { name, price, description, image_url } = data;
  const numericPrice = Number(price);

  if (!name || !description || !image_url) {
    return 'Name, description, and image URL are required';
  }

  if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
    return 'Price must be a positive number';
  }

  return '';
}

router.get('/', async (req, res, next) => {
  try {
    const products = await db.all('SELECT * FROM products ORDER BY created_at DESC');
    res.json(products);
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const product = await db.get('SELECT * FROM products WHERE id = ?', [req.params.id]);

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    res.json(product);
  } catch (error) {
    next(error);
  }
});

router.post('/', authenticate, authorizeRoles('admin'), async (req, res, next) => {
  try {
    const validationError = validateProduct(req.body);

    if (validationError) {
      return res.status(400).json({ message: validationError });
    }

    const { name, price, description, image_url } = req.body;
    const result = await db.run(
      'INSERT INTO products (name, price, description, image_url) VALUES (?, ?, ?, ?)',
      [name.trim(), Number(price), description.trim(), image_url.trim()]
    );

    res.status(201).json({
      message: 'Product created',
      productId: result.id
    });
  } catch (error) {
    next(error);
  }
});

router.put('/:id', authenticate, authorizeRoles('admin'), async (req, res, next) => {
  try {
    const validationError = validateProduct(req.body);

    if (validationError) {
      return res.status(400).json({ message: validationError });
    }

    const { name, price, description, image_url } = req.body;
    const result = await db.run(
      'UPDATE products SET name = ?, price = ?, description = ?, image_url = ? WHERE id = ?',
      [name.trim(), Number(price), description.trim(), image_url.trim(), req.params.id]
    );

    if (result.changes === 0) {
      return res.status(404).json({ message: 'Product not found' });
    }

    res.json({ message: 'Product updated' });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', authenticate, authorizeRoles('admin'), async (req, res, next) => {
  try {
    const result = await db.run('DELETE FROM products WHERE id = ?', [req.params.id]);

    if (result.changes === 0) {
      return res.status(404).json({ message: 'Product not found' });
    }

    res.json({ message: 'Product deleted' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
