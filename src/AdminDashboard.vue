
<script setup>
import { ref, onMounted, onUnmounted, computed } from 'vue'

const props = defineProps({
  accessToken: {
    type: String,
    required: true
  }
})

const orders = ref([])
const newOrderNotice = ref('')
let orderRefreshTimer = null
let hasLoadedOrders = false
// Store control
const storeIsOpen = ref(true)
const storeLoading = ref(false)
const storeSaving = ref(false)
const storeError = ref('')
const storeSuccess = ref('')
const loading = ref(false)
const error = ref('')
async function fetchStoreSettings() {
  storeLoading.value = true
  storeError.value = ''

  try {
    const response = await fetch(
      '/.netlify/functions/admin-store-settings',
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${props.accessToken}`
        }
      }
    )

    const result = await response.json()

    if (!response.ok) {
      throw new Error(result.error || 'Unable to load store settings')
    }

    storeIsOpen.value = result.isOpen

  } catch (err) {
    storeError.value = err.message || 'Unable to load store settings'
  } finally {
    storeLoading.value = false
  }
}

async function updateStoreStatus() {
  if (storeSaving.value || storeLoading.value) return

  const newStatus = !storeIsOpen.value

  const confirmed = window.confirm(
    newStatus
      ? 'Are you sure you want to OPEN AFK STORE?'
      : 'Are you sure you want to CLOSE AFK STORE?'
  )

  if (!confirmed) return

  storeSaving.value = true
  storeError.value = ''
  storeSuccess.value = ''

  try {
    const response = await fetch(
      '/.netlify/functions/admin-store-settings',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${props.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          isOpen: newStatus
        })
      }
    )

    const result = await response.json()

    if (!response.ok) {
      throw new Error(result.error || 'Unable to update store')
    }

    storeIsOpen.value = result.isOpen
    storeSuccess.value = result.isOpen
      ? 'AFK STORE is now OPEN!'
      : 'AFK STORE is now CLOSED!'

  } catch (err) {
    storeError.value = err.message || 'Unable to update store'
  } finally {
    storeSaving.value = false
  }
}
async function fetchOrders() {
  loading.value = true
  error.value = ''

  try {
    const response = await fetch(
      '/.netlify/functions/admin-orders',
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${props.accessToken}`
        }
      }
    )

    const result = await response.json()

    if (!response.ok) {
      throw new Error(result.error || 'Failed to load orders')
    }

    const incomingOrders = result.orders || []

if (hasLoadedOrders) {
  const previousIds = new Set(orders.value.map(order => order.id))

  const newOrders = incomingOrders.filter(
    order => !previousIds.has(order.id)
  )

  if (newOrders.length > 0) {
    const newestOrder = newOrders[0]

    newOrderNotice.value =
      `New order received: ${newestOrder.order_code} (${newestOrder.roblox_username})`
  }
}

orders.value = incomingOrders
hasLoadedOrders = true

  } catch (err) {
    error.value = err.message || 'Unable to load orders'
  } finally {
    loading.value = false
  }
}


const updatingOrderId = ref('')

async function reviewOrder(order, action) {
  const adminNote = window.prompt(
    action === 'approve'
      ? 'Optional approval note:'
      : 'Reason for rejecting this payment:'
  )

  if (adminNote === null) return
if (action === 'reject' && !adminNote.trim()) {
  alert('Please enter a reason before rejecting this payment.')
  return
}
  updatingOrderId.value = order.id
  error.value = ''

  try {
    const response = await fetch(
      '/.netlify/functions/admin-update-order',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${props.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          orderId: order.id,
          action,
          adminNote
        })
      }
    )

    const result = await response.json()

    if (!response.ok) {
      throw new Error(result.error || 'Unable to update order')
    }

    order.status = result.order.status
    order.admin_note = result.order.admin_note
    await fetchOrders()
  } catch (err) {
    error.value = err.message || 'Unable to update order'
  } finally {
    updatingOrderId.value = ''
  }
}

onMounted(() => {
  fetchOrders()
  fetchStoreSettings()

  orderRefreshTimer = setInterval(() => {
    fetchOrders()
  }, 15000)
})

onUnmounted(() => {
  if (orderRefreshTimer) {
    clearInterval(orderRefreshTimer)
    orderRefreshTimer = null
  }
})

const activeTab = ref('Overview')

const stats = computed(() => [
  {
    label: 'Total Orders',
    value: orders.value.length,
    icon: '📦'
  },
  {
    label: 'Pending Review',
    value: orders.value.filter(
      order => order.status === 'Pending Verification'
    ).length,
    icon: '⏳'
  },
  {
    label: 'Approved',
    value: orders.value.filter(
      order => order.status === 'Approved'
    ).length,
    icon: '✅'
  },
  {
    label: 'Rejected',
    value: orders.value.filter(
      order => order.status === 'Rejected'
    ).length,
    icon: '❌'
  }
])

const menuItems = ['Overview', 'Orders', 'Payments', 'Store Settings']
</script>

<template>
  <div class="admin-dashboard">
    <aside class="sidebar">
      <h2>✦ AFK STORE</h2>
      <p class="admin-label">ADMIN PANEL</p>

      <button
        v-for="item in menuItems"
        :key="item"
        :class="{ active: activeTab === item }"
        @click="activeTab = item"
      >
        {{ item }}
      </button>

      <div class="sidebar-footer">AFK STORE MANAGEMENT</div>
    </aside>

    <main class="main-content">
    <div v-if="newOrderNotice" class="new-order-alert">
  🔔 {{ newOrderNotice }}
  <button @click="newOrderNotice = ''">✕</button>
</div>
      <header>
        <div>
          <p>ADMINISTRATION</p>
          <h1>{{ activeTab }}</h1>
        </div>
        <span class="admin-badge">OWNER ADMIN</span>
      </header>

      <template v-if="activeTab === 'Overview'">
  <p v-if="loading">Loading orders...</p>

  <p v-else-if="error" class="error-message">
    {{ error }}
  </p>
      
        <h2>Store Overview</h2>
        <p class="subtitle">Welcome to your AFK STORE control center.</p>

        <div class="stats-grid">
          <div v-for="stat in stats" :key="stat.label" class="stat-card">
            <span>{{ stat.icon }}</span>
            <p>{{ stat.label }}</p>
            <h2>{{ stat.value }}</h2>
          </div>
        </div>

        <section class="content-card">
  <h2>Recent Activity</h2>

  <p v-if="orders.length === 0">
    No order activity yet.
  </p>

  <div v-for="order in orders.slice(0, 5)" :key="order.id">
    <p>
      <strong>{{ order.order_code }}</strong>
      — {{ order.roblox_username }}
      — {{ order.package_robux }} Robux
      — {{ order.status }}
    </p>
  </div>
</section>
      </template>

      <template v-else-if="activeTab === 'Orders'">
  <section class="content-card">
    <h2>Order Management</h2>

    <p v-if="loading">Loading orders...</p>

    <p v-else-if="error" class="error-message">
      {{ error }}
    </p>

    <p v-else-if="orders.length === 0">
      No customer orders found.
    </p>

    <div v-else class="orders-table-wrapper">
      <table class="orders-table">
        <thead>
          <tr>
            <th>Order ID</th>
            <th>Roblox User</th>
            <th>Package</th>
            <th>Amount</th>
            <th>Payment</th>
            <th>Status</th>
            <th>Date & Time</th>
          </tr>
        </thead>

        <tbody>
          <tr v-for="order in orders" :key="order.id">
            <td>{{ order.order_code }}</td>
            <td>{{ order.roblox_username }}</td>
            <td>{{ order.package_robux }} Robux</td>
            <td>${{ Number(order.amount).toFixed(2) }}</td>
            <td>{{ order.payment_method || 'Not selected' }}</td>
            <td>{{ order.status }}</td>
<td>
  {{ order.created_at
    ? new Date(order.created_at).toLocaleString('en-GB', {
        timeZone: 'Asia/Phnom_Penh',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      })
    : 'N/A' }}
</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

      <template v-else-if="activeTab === 'Payments'">
  <section class="content-card">
    <h2>Payment Verification</h2>

    <p v-if="loading">Loading payments...</p>

    <p v-else-if="error" class="error-message">
      {{ error }}
    </p>

    <div
      v-else-if="orders.filter(order => order.status === 'Pending Verification').length === 0"
    >
      <p>No payments waiting for verification.</p>
    </div>

    <div
      v-for="order in orders.filter(order => order.status === 'Pending Verification')"
      :key="order.id"
      class="payment-review"
    >
      <h3>{{ order.order_code }}</h3>
      <p>Roblox: {{ order.roblox_username }}</p>
      <p>Package: {{ order.package_robux }} Robux</p>
      <p>Amount: ${{ Number(order.amount).toFixed(2) }}</p>
      <p>Status: {{ order.status }}</p>
      <p>Payment: {{ order.payment_method }}</p>
      <div v-if="order.payment_proof_signed_url" class="proof-preview">
  <p>Payment Screenshot:</p>
  <a
    :href="order.payment_proof_signed_url"
    target="_blank"
    rel="noopener noreferrer"
  >
    <img
      :src="order.payment_proof_signed_url"
      alt="Customer payment proof"
    />
  </a>
</div>


<p v-else>No payment screenshot available.</p>

<div class="review-actions">
  <button
    class="approve-button"
    :disabled="updatingOrderId !== ''"
    @click="reviewOrder(order, 'approve')"
  >
    {{ updatingOrderId === order.id ? 'Processing...' : 'Approve Payment' }}
  </button>

  <button
    class="reject-button"
    :disabled="updatingOrderId !== ''"
    @click="reviewOrder(order, 'reject')"
  >
    {{ updatingOrderId === order.id ? 'Processing...' : 'Reject Payment' }}
  </button>
</div>

    </div>
  </section>
</template>

      <template v-else-if="activeTab === 'Store Settings'">
  <section class="content-card store-control">

    <h2>Store Control</h2>

    <p>Manually manage your AFK STORE availability.</p>

    <div v-if="storeLoading">
      Loading store settings...
    </div>

    <div v-else>

      <div
        class="store-status"
        :class="storeIsOpen ? 'status-open' : 'status-closed'"
      >
        {{ storeIsOpen ? 'STORE IS OPEN' : 'STORE IS CLOSED' }}
      </div>

      <p>
        {{ storeIsOpen
          ? 'Customers can browse packages and place new orders.'
          : 'Customers can browse packages, but cannot place new orders.'
        }}
      </p>

      <button
        class="store-toggle-button"
        :class="storeIsOpen ? 'close-store' : 'open-store'"
        :disabled="storeSaving"
        @click="updateStoreStatus"
      >
        {{
          storeSaving
            ? 'Updating...'
            : storeIsOpen
              ? 'CLOSE STORE'
              : 'OPEN STORE'
        }}
      </button>

    </div>

    <p v-if="storeError" class="error-message">
      {{ storeError }}
    </p>

    <p v-if="storeSuccess" class="store-success">
      {{ storeSuccess }}
    </p>

    </section>
</template>

</main>
</div>
</template>

<style scoped>
.admin-dashboard {
  min-height: 100vh;
  display: flex;
  background: #08091d;
  color: white;
  font-family: Arial, sans-serif;
}

.sidebar {
  width: 245px;
  min-height: 100vh;
  padding: 28px 18px;
  background: #111229;
  border-right: 1px solid #292747;
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
}

.sidebar h2 {
  color: #65dfff;
  margin-bottom: 35px;
}

.admin-label,
header p {
  color: #8989aa;
  font-size: 11px;
  letter-spacing: 2px;
}

.sidebar button {
  text-align: left;
  padding: 15px;
  margin: 5px 0;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: #c3c5e7;
  cursor: pointer;
}

.sidebar button.active,
.sidebar button:hover {
  background: #292044;
  color: #65dfff;
}

.sidebar-footer {
  margin-top: auto;
  color: #777794;
  font-size: 10px;
}

.main-content {
  flex: 1;
  min-width: 0;
  padding: 35px;
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 45px;
}

header h1 {
  margin-top: 8px;
}

.admin-badge {
  color: #65dfff;
  border: 1px solid #5545a0;
  border-radius: 20px;
  padding: 9px 15px;
  font-size: 12px;
}

.subtitle,
.content-card p,
.stat-card p {
  color: #aaaac5;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 18px;
  margin: 25px 0;
}

.stat-card,
.content-card {
  background: #17152e;
  border: 1px solid #302b50;
  border-radius: 17px;
  padding: 23px;
}

.stat-card span {
  font-size: 25px;
}

.stat-card h2 {
  font-size: 30px;
  margin-bottom: 0;
}

.content-card {
  margin-top: 25px;
}
.orders-table-wrapper {
  width: 100%;
  overflow-x: auto;
  margin-top: 20px;
}

.orders-table {
  width: 100%;
  border-collapse: collapse;
  min-width: 650px;
  text-align: left;
}

.orders-table th,
.orders-table td {
  padding: 15px;
  border-bottom: 1px solid #302b50;
}

.orders-table th {
  color: #65dfff;
  font-size: 13px;
}

.orders-table td {
  color: #c3c5e7;
  font-size: 13px;
}
@media (max-width: 750px) {
  .sidebar {
    width: 155px;
    padding: 18px 10px;
  }

  .main-content {
    padding: 18px;
  }

  .stats-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  header {
    align-items: flex-start;
    gap: 12px;
    flex-wrap: wrap;
  }
}

@media (max-width: 420px) {
  .sidebar {
    width: 125px;
  }

  .sidebar h2 {
    font-size: 15px;
  }

  .main-content {
    padding: 12px;
  }
}
.error-message {
  color: #ff829e;
  margin: 15px 0;
}
.payment-review {
  background: #111229;
  border: 1px solid #302b50;
  border-radius: 14px;
  padding: 20px;
  margin-top: 18px;
}

.payment-review h3 {
  color: #65dfff;
  margin-bottom: 14px;
}

.payment-review p {
  color: #c3c5e7;
  margin: 9px 0;
  font-size: 14px;
}
.proof-preview {
  margin-top: 18px;
}

.proof-preview img {
  display: block;
  width: 100%;
  max-width: 420px;
  max-height: 500px;
  object-fit: contain;
  margin-top: 10px;
  border-radius: 12px;
  border: 1px solid #302b50;
  background: #08091d;
}

.review-actions {
  display: flex;
  gap: 12px;
  margin-top: 22px;
  flex-wrap: wrap;
}

.review-actions button {
  padding: 12px 20px;
  border: none;
  border-radius: 9px;
  font-weight: bold;
  cursor: pointer;
  transition: opacity 0.2s ease;
}

.approve-button {
  background: #16a36a;
  color: white;
}

.reject-button {
  background: #d9435f;
  color: white;
}

.review-actions button:hover {
  opacity: 0.85;
}

.review-actions button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.store-control {
  max-width: 750px;
}

.store-status {
  display: inline-block;
  padding: 12px 22px;
  margin: 20px 0;
  border-radius: 12px;
  font-weight: bold;
  letter-spacing: 1px;
}

.status-open {
  background: #123d30;
  color: #4be3a2;
  border: 1px solid #16a36a;
}

.status-closed {
  background: #451c2b;
  color: #ff829e;
  border: 1px solid #d9435f;
}

.store-toggle-button {
  display: block;
  width: 100%;
  max-width: 300px;
  padding: 15px 22px;
  margin-top: 25px;
  border: none;
  border-radius: 12px;
  color: white;
  font-weight: bold;
  cursor: pointer;
}

.close-store {
  background: #d9435f;
}

.open-store {
  background: #16a36a;
}

.store-toggle-button:disabled {
  opacity: .5;
  cursor: not-allowed;
}

.store-success {
  color: #4be3a2 !important;
  margin-top: 15px;
}
.new-order-alert {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 15px;
  padding: 16px 20px;
  margin-bottom: 20px;
  border: 1px solid #12d9a3;
  border-radius: 14px;
  background: #102d2b;
  color: #65edc2;
  font-weight: bold;
  box-shadow: 0 0 18px #12d9a322;
}

.new-order-alert button {
  border: 0;
  background: transparent;
  color: white;
  font-size: 20px;
  cursor: pointer;
}
</style>
