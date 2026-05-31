(function () {
  const TOKEN_KEY = 'shopnest_token';
  const USER_KEY = 'shopnest_user';
  const CART_KEY = 'shopnest_cart';
  const page = document.body.dataset.page;

  const state = {
    products: [],
    adminProducts: [],
    adminOrders: []
  };

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function getUser() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY));
    } catch (error) {
      return null;
    }
  }

  function saveAuth(data) {
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    updateNavigation();
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    updateNavigation();
    window.location.href = 'index.html';
  }

  async function api(path, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    };

    const token = getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(path, {
      ...options,
      headers
    });

    let data = {};
    try {
      data = await response.json();
    } catch (error) {
      data = {};
    }

    if (!response.ok) {
      throw new Error(data.message || 'Request failed');
    }

    return data;
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => {
      const entities = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
      };

      return entities[character];
    });
  }

  function formatPrice(value) {
    return Number(value || 0).toLocaleString('en-US', {
      style: 'currency',
      currency: 'USD'
    });
  }

  function formatDate(value) {
    return new Date(value).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  }

  function showToast(message) {
    const toast = document.getElementById('toast');

    if (!toast) {
      return;
    }

    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => {
      toast.classList.remove('show');
    }, 2600);
  }

  function getCart() {
    try {
      const cart = JSON.parse(localStorage.getItem(CART_KEY));
      return Array.isArray(cart) ? cart : [];
    } catch (error) {
      return [];
    }
  }

  function saveCart(cart) {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    updateCartCount();
  }

  function updateCartCount() {
    const totalQuantity = getCart().reduce((sum, item) => sum + Number(item.quantity || 0), 0);

    document.querySelectorAll('#cartCount').forEach((element) => {
      element.textContent = totalQuantity;
    });
  }

  function updateNavigation() {
    const user = getUser();

    document.querySelectorAll('[data-auth-link]').forEach((element) => {
      element.hidden = !user;
    });

    document.querySelectorAll('[data-guest-link]').forEach((element) => {
      element.hidden = Boolean(user);
    });

    document.querySelectorAll('[data-admin-link]').forEach((element) => {
      element.hidden = !user || user.role !== 'admin';
    });

    const logoutButton = document.getElementById('logoutBtn');
    if (logoutButton) {
      logoutButton.hidden = !user;
      logoutButton.onclick = logout;
    }
  }

  function requireAuth() {
    if (!getToken() || !getUser()) {
      window.location.href = 'login.html';
      return false;
    }

    return true;
  }

  function requireAdmin() {
    const user = getUser();

    if (!getToken() || !user) {
      window.location.href = 'login.html';
      return false;
    }

    if (user.role !== 'admin') {
      showToast('Admin access is required');
      window.setTimeout(() => {
        window.location.href = 'index.html';
      }, 900);
      return false;
    }

    return true;
  }

  function productCard(product) {
    return `
      <article class="product-card">
        <img src="${escapeHtml(product.image_url)}" alt="${escapeHtml(product.name)}">
        <div class="product-body">
          <div class="product-title-row">
            <h3>${escapeHtml(product.name)}</h3>
            <span class="price">${formatPrice(product.price)}</span>
          </div>
          <p>${escapeHtml(product.description)}</p>
          <button class="button primary add-to-cart" type="button" data-product-id="${product.id}">
            Add to Cart
          </button>
        </div>
      </article>
    `;
  }

  async function loadProducts(targetId, limit) {
    const target = document.getElementById(targetId);

    if (!target) {
      return;
    }

    try {
      const products = await api('/api/products');
      state.products = products;
      const visibleProducts = limit ? products.slice(0, limit) : products;

      if (visibleProducts.length === 0) {
        target.innerHTML = '<div class="empty-state">No products have been added yet.</div>';
        return;
      }

      target.innerHTML = visibleProducts.map(productCard).join('');
      target.querySelectorAll('.add-to-cart').forEach((button) => {
        button.addEventListener('click', () => addToCart(Number(button.dataset.productId)));
      });
    } catch (error) {
      target.innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
    }
  }

  async function addToCart(productId) {
    try {
      await api('/api/cart/items', {
        method: 'POST',
        body: JSON.stringify({
          product_id: productId,
          quantity: 1
        })
      });

      const cart = getCart();
      const existingItem = cart.find((item) => item.product_id === productId);

      if (existingItem) {
        existingItem.quantity = Math.min(Number(existingItem.quantity) + 1, 99);
      } else {
        cart.push({
          product_id: productId,
          quantity: 1
        });
      }

      saveCart(cart);
      showToast('Added to cart');
    } catch (error) {
      showToast(error.message);
    }
  }

  async function renderCart() {
    const container = document.getElementById('cartItems');
    const totalElement = document.getElementById('cartTotal');

    if (!container || !totalElement) {
      return;
    }

    const cart = getCart();

    if (cart.length === 0) {
      container.innerHTML = '<div class="empty-state">Your cart is empty.</div>';
      totalElement.textContent = formatPrice(0);
      return;
    }

    try {
      const summary = await api('/api/cart/summary', {
        method: 'POST',
        body: JSON.stringify({ items: cart })
      });

      saveCart(
        summary.items.map((item) => ({
          product_id: item.product_id,
          quantity: item.quantity
        }))
      );

      if (summary.items.length === 0) {
        container.innerHTML = '<div class="empty-state">The items in your cart are no longer available.</div>';
        totalElement.textContent = formatPrice(0);
        return;
      }

      container.innerHTML = summary.items
        .map(
          (item) => `
            <article class="cart-row">
              <img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.name)}">
              <div>
                <h3>${escapeHtml(item.name)}</h3>
                <p class="muted">${escapeHtml(item.description)}</p>
              </div>
              <label class="quantity-control">
                Quantity
                <input class="quantity-input" type="number" min="1" max="99" value="${item.quantity}" data-product-id="${item.product_id}">
              </label>
              <strong class="price">${formatPrice(item.subtotal)}</strong>
              <button class="button secondary remove-item" type="button" data-product-id="${item.product_id}">
                Remove
              </button>
            </article>
          `
        )
        .join('');

      totalElement.textContent = formatPrice(summary.total);

      container.querySelectorAll('.quantity-input').forEach((input) => {
        input.addEventListener('change', () => {
          updateCartQuantity(Number(input.dataset.productId), Number(input.value));
        });
      });

      container.querySelectorAll('.remove-item').forEach((button) => {
        button.addEventListener('click', () => removeCartItem(Number(button.dataset.productId)));
      });
    } catch (error) {
      container.innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
    }
  }

  async function updateCartQuantity(productId, quantity) {
    const safeQuantity = Math.min(Math.max(Number(quantity) || 1, 1), 99);

    try {
      await api(`/api/cart/items/${productId}`, {
        method: 'PUT',
        body: JSON.stringify({ quantity: safeQuantity })
      });

      const cart = getCart().map((item) =>
        item.product_id === productId ? { ...item, quantity: safeQuantity } : item
      );
      saveCart(cart);
      renderCart();
    } catch (error) {
      showToast(error.message);
    }
  }

  async function removeCartItem(productId) {
    try {
      await api(`/api/cart/items/${productId}`, {
        method: 'DELETE'
      });
    } catch (error) {
      showToast(error.message);
    }

    saveCart(getCart().filter((item) => item.product_id !== productId));
    renderCart();
  }

  async function checkout() {
    if (!requireAuth()) {
      return;
    }

    const cart = getCart();

    if (cart.length === 0) {
      showToast('Your cart is empty');
      return;
    }

    try {
      const result = await api('/api/orders', {
        method: 'POST',
        body: JSON.stringify({ items: cart })
      });

      saveCart([]);
      showToast(`Order #${result.orderId} created`);
      window.setTimeout(() => {
        window.location.href = 'orders.html';
      }, 700);
    } catch (error) {
      showToast(error.message);
    }
  }

  function orderCard(order, showCustomer) {
    const customer = showCustomer
      ? `<p class="muted">${escapeHtml(order.customer_name)} - ${escapeHtml(order.customer_email)}</p>`
      : '';

    const items = (order.items || [])
      .map(
        (item) => `
          <div class="order-item">
            <img src="${escapeHtml(item.product_image_url)}" alt="${escapeHtml(item.product_name)}">
            <div>
              <strong>${escapeHtml(item.product_name)}</strong>
              <p class="muted">Qty ${item.quantity} x ${formatPrice(item.price)}</p>
            </div>
            <strong>${formatPrice(Number(item.price) * Number(item.quantity))}</strong>
          </div>
        `
      )
      .join('');

    return `
      <article class="order-card">
        <div class="order-header">
          <div>
            <h3>Order #${order.id}</h3>
            <p class="muted">${formatDate(order.created_at)}</p>
            ${customer}
          </div>
          <div>
            <span class="status">${escapeHtml(order.status)}</span>
            <p><strong>${formatPrice(order.total_amount)}</strong></p>
          </div>
        </div>
        <div class="order-items">${items}</div>
      </article>
    `;
  }

  function renderOrders(orders, targetId, showCustomer) {
    const target = document.getElementById(targetId);

    if (!target) {
      return;
    }

    if (!orders || orders.length === 0) {
      target.innerHTML = '<div class="empty-state">No orders found.</div>';
      return;
    }

    target.innerHTML = orders.map((order) => orderCard(order, showCustomer)).join('');
  }

  async function loadUserOrders() {
    if (!requireAuth()) {
      return;
    }

    try {
      const orders = await api('/api/orders');
      renderOrders(orders, 'ordersList', false);
    } catch (error) {
      document.getElementById('ordersList').innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
    }
  }

  function handleAuthForms() {
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');

    if (loginForm) {
      loginForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const formData = new FormData(loginForm);

        try {
          const data = await api('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify(Object.fromEntries(formData))
          });
          saveAuth(data);
          window.location.href = data.user.role === 'admin' ? 'admin.html' : 'product.html';
        } catch (error) {
          showToast(error.message);
        }
      });
    }

    if (registerForm) {
      registerForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const formData = new FormData(registerForm);

        try {
          const data = await api('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify(Object.fromEntries(formData))
          });
          saveAuth(data);
          window.location.href = 'product.html';
        } catch (error) {
          showToast(error.message);
        }
      });
    }
  }

  function fillProductForm(product) {
    const form = document.getElementById('productForm');
    const title = document.getElementById('productFormTitle');

    if (!form) {
      return;
    }

    form.elements.id.value = product ? product.id : '';
    form.elements.name.value = product ? product.name : '';
    form.elements.price.value = product ? product.price : '';
    form.elements.image_url.value = product ? product.image_url : '';
    form.elements.description.value = product ? product.description : '';

    if (title) {
      title.textContent = product ? 'Edit Product' : 'Add Product';
    }
  }

  function updateAdminStats() {
    const productCount = document.getElementById('adminProductCount');
    const orderCount = document.getElementById('adminOrderCount');
    const revenue = document.getElementById('adminRevenue');

    if (productCount) {
      productCount.textContent = state.adminProducts.length;
    }

    if (orderCount) {
      orderCount.textContent = state.adminOrders.length;
    }

    if (revenue) {
      const totalRevenue = state.adminOrders.reduce(
        (sum, order) => sum + Number(order.total_amount || 0),
        0
      );
      revenue.textContent = formatPrice(totalRevenue);
    }
  }

  async function loadAdminProducts() {
    const target = document.getElementById('adminProducts');

    if (!target) {
      return;
    }

    const products = await api('/api/products');
    state.adminProducts = products;
    updateAdminStats();

    if (products.length === 0) {
      target.innerHTML = '<tr><td colspan="3">No products found.</td></tr>';
      return;
    }

    target.innerHTML = products
      .map(
        (product) => `
          <tr>
            <td>
              <strong>${escapeHtml(product.name)}</strong>
              <p class="muted">${escapeHtml(product.description).slice(0, 80)}</p>
            </td>
            <td>${formatPrice(product.price)}</td>
            <td>
              <div class="table-actions">
                <button class="button secondary small edit-product" type="button" data-product-id="${product.id}">Edit</button>
                <button class="button danger small delete-product" type="button" data-product-id="${product.id}">Delete</button>
              </div>
            </td>
          </tr>
        `
      )
      .join('');

    target.querySelectorAll('.edit-product').forEach((button) => {
      button.addEventListener('click', () => {
        const product = state.adminProducts.find(
          (item) => item.id === Number(button.dataset.productId)
        );
        fillProductForm(product);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    target.querySelectorAll('.delete-product').forEach((button) => {
      button.addEventListener('click', async () => {
        const productId = Number(button.dataset.productId);

        if (!window.confirm('Delete this product?')) {
          return;
        }

        try {
          await api(`/api/products/${productId}`, { method: 'DELETE' });
          showToast('Product deleted');
          fillProductForm(null);
          await loadAdminProducts();
        } catch (error) {
          showToast(error.message);
        }
      });
    });
  }

  async function loadAdminOrders() {
    const orders = await api('/api/orders/all');
    state.adminOrders = orders;
    updateAdminStats();
    renderOrders(orders, 'adminOrders', true);
  }

  function handleAdminForm() {
    const form = document.getElementById('productForm');
    const resetButton = document.getElementById('resetProductForm');

    if (resetButton) {
      resetButton.addEventListener('click', () => fillProductForm(null));
    }

    if (!form) {
      return;
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const formData = new FormData(form);
      const product = Object.fromEntries(formData);
      const isEditing = Boolean(product.id);
      const path = isEditing ? `/api/products/${product.id}` : '/api/products';

      delete product.id;

      try {
        await api(path, {
          method: isEditing ? 'PUT' : 'POST',
          body: JSON.stringify(product)
        });

        showToast(isEditing ? 'Product updated' : 'Product added');
        fillProductForm(null);
        await loadAdminProducts();
      } catch (error) {
        showToast(error.message);
      }
    });
  }

  async function initAdmin() {
    if (!requireAdmin()) {
      return;
    }

    try {
      handleAdminForm();
      await Promise.all([loadAdminProducts(), loadAdminOrders()]);
    } catch (error) {
      showToast(error.message);
    }
  }

  function initNavigationToggle() {
    const toggle = document.querySelector('.nav-toggle');
    const nav = document.querySelector('.site-nav');

    if (!toggle || !nav) {
      return;
    }

    toggle.addEventListener('click', () => {
      nav.classList.toggle('open');
    });
  }

  function init() {
    updateNavigation();
    updateCartCount();
    initNavigationToggle();

    if (page === 'home') {
      loadProducts('featuredProducts', 4);
    }

    if (page === 'products') {
      loadProducts('productGrid');
    }

    if (page === 'login' || page === 'register') {
      handleAuthForms();
    }

    if (page === 'cart') {
      renderCart();
      const checkoutButton = document.getElementById('checkoutBtn');
      if (checkoutButton) {
        checkoutButton.addEventListener('click', checkout);
      }
    }

    if (page === 'orders') {
      loadUserOrders();
    }

    if (page === 'admin') {
      initAdmin();
    }
  }

  init();
})();
