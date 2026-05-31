# ShopNest E-Commerce App

A full-stack e-commerce web application built with Node.js, Express.js, SQLite, HTML, CSS, and vanilla JavaScript.

## Features

- User registration and login
- JWT authentication
- Role-based access for Admin and User
- Product catalog with responsive cards
- Admin product create, edit, and delete
- Local shopping cart with API-based product validation
- Checkout and order creation
- User order history
- Admin view of all orders

## Tech Stack

- Backend: Node.js, Express.js
- Database: SQLite with the `sqlite3` package
- Frontend: HTML, CSS, vanilla JavaScript
- Authentication: JSON Web Tokens

## Folder Structure

```text
ecommerce-app/
|-- package.json
|-- server.js
|-- .gitignore
|-- README.md
|-- config/
|   `-- db.js
|-- middleware/
|   `-- auth.js
|-- routes/
|   |-- auth.js
|   |-- cart.js
|   |-- products.js
|   `-- orders.js
|-- public/
|   |-- index.html
|   |-- product.html
|   |-- login.html
|   |-- register.html
|   |-- cart.html
|   |-- orders.html
|   |-- admin.html
|   |-- style.css
|   `-- app.js
`-- database/
    |-- ecommerce.db
    `-- schema.sql
```

## Setup

1. Install dependencies:

```bash
npm install
```

2. Start the app:

```bash
npm start
```

3. Open the app:

```text
http://localhost:3000
```

The SQLite database is stored at `database/ecommerce.db`. It is created and seeded automatically from `database/schema.sql` the first time the server starts.

## Optional Environment Variable

Set a stronger JWT secret before using the app outside local development.

PowerShell:

```powershell
$env:JWT_SECRET="replace_this_with_a_long_secret"
npm start
```

macOS/Linux:

```bash
export JWT_SECRET=replace_this_with_a_long_secret
npm start
```

## Demo Accounts

Seeded by `database/schema.sql`:

```text
Admin
Email: admin@example.com
Password: admin123

User
Email: user@example.com
Password: user123
```

## API Routes

Authentication:

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`

Products:

- `GET /api/products`
- `GET /api/products/:id`
- `POST /api/products` Admin only
- `PUT /api/products/:id` Admin only
- `DELETE /api/products/:id` Admin only

Cart:

- `POST /api/cart/summary`
- `POST /api/cart/items`
- `PUT /api/cart/items/:productId`
- `DELETE /api/cart/items/:productId`

Orders:

- `POST /api/orders`
- `GET /api/orders`
- `GET /api/orders/:id`
- `GET /api/orders/all` Admin only

## Notes

- Frontend files are stored inside the `public` folder.
- The cart is stored in browser localStorage and validated by backend APIs before checkout.
- Product prices are always recalculated on the server when an order is created.
- SQLite foreign keys are enabled in `config/db.js`.
- Replace `JWT_SECRET` before using the app outside local development.
