
<script setup>
import { ref, onMounted } from 'vue'

const username = ref('')
const loading = ref(false)
const error = ref('')
const account = ref(null)
const selectedPackage = ref(null)
const showOrderConfirmation = ref(false)
const orderId = ref('')
const paymentUpdateToken = ref('')
const orderStatus = ref('Pending Payment')
const selectedPayment = ref('')
const savingOrder = ref(false)
const orderError = ref('')
const savingPayment = ref(false)
const paymentError = ref('')
const proofFile = ref(null)
const uploadingProof = ref(false)
const proofError = ref('')
const proofSuccess = ref('')
const storeIsOpen = ref(false)
const storeStatusLoading = ref(true)
const storeStatusError = ref('')
// Customer Order Tracking
const trackingOrderCode = ref('')
const trackingLoading = ref(false)
const trackingError = ref('')
const trackedOrder = ref(null)

async function trackOrder() {
  trackingError.value = ''
  trackedOrder.value = null

  const orderCode = trackingOrderCode.value.trim()

  if (!orderCode) {
    trackingError.value = 'Please enter your Order ID.'
    return
  }

  trackingLoading.value = true

  try {
    const response = await fetch('/.netlify/functions/track-order', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ orderCode }),
    })

    const data = await response.json()

    if (!response.ok || !data.success) {
      throw new Error(data.error || 'Unable to find your order.')
    }

    trackedOrder.value = data.order
  } catch (error) {
    trackingError.value = error.message || 'Unable to track order.'
  } finally {
    trackingLoading.value = false
  }
}

async function fetchStoreStatus() {
  storeStatusLoading.value = true
  storeStatusError.value = ''

  try {
    const response = await fetch('/.netlify/functions/store-status', {
      cache: 'no-store'
    })

    const data = await response.json()

    if (!response.ok || typeof data.isOpen !== 'boolean') {
      throw new Error('Store status unavailable')
    }

    storeIsOpen.value = data.isOpen
  } catch (error) {
    storeStatusError.value = 'Store status is temporarily unavailable. Please try again later.'
  } finally {
    storeStatusLoading.value = false
  }
}

onMounted(() => {
  fetchStoreStatus()
})
async function searchAccount() {
  const name = username.value.trim().replace(/^@/, '')
  error.value = ''
  account.value = null

  if (!name) {
    error.value = 'Please enter a Roblox username.'
    return
  }

  loading.value = true

  try {
    const response = await fetch(
  '/.netlify/functions/roblox-lookup',
  {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({ username: name })
    })

    const data = await response.json()
    if (!response.ok) throw new Error(data.error || 'Account not found.')

    account.value = data
  } catch (err) {
    error.value = err.message || 'Unable to search this account.'
  } finally {
    loading.value = false
  }
}

async function continueToOrder() {
  if (!account.value) {
    alert('Please search your Roblox account first.')
    return
  }

  if (!selectedPackage.value) {
    alert('Please select a Robux package.')
    return
  }

  savingOrder.value = true
  orderError.value = ''

  const randomValues = new Uint32Array(2)
crypto.getRandomValues(randomValues)

const randomNumber =
  BigInt(randomValues[0]) * 4294967296n +
  BigInt(randomValues[1])

const newOrderCode =
  'AFK-' + (randomNumber % 10000000000000000n)
    .toString()
    .padStart(16, '0')

  try {
    const response = await fetch(
      '/.netlify/functions/create-order',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          orderCode: newOrderCode,
          robloxUsername: account.value.username,
          robloxUserId: String(account.value.id),
          displayName: account.value.displayName,
          packageRobux: selectedPackage.value,
        }),
      }
    )

    const data = await response.json()

    if (!response.ok || !data.success) {
      throw new Error(data.error || 'Unable to create order.')
    }

    orderId.value = data.order.order_code
    paymentUpdateToken.value = data.paymentUpdateToken
    orderStatus.value = data.order.status
    selectedPayment.value = ''
    showOrderConfirmation.value = true
  } catch (err) {
    orderError.value = err.message || 'Unable to create order.'
  } finally {
    savingOrder.value = false
  }
}
async function selectPaymentMethod(method) {
  if (method !== 'ABA Bank') return

  savingPayment.value = true
  paymentError.value = ''

  try {
    const response = await fetch(
      '/.netlify/functions/update-payment-method',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          orderCode: orderId.value,
          paymentMethod: method,
          paymentUpdateToken: paymentUpdateToken.value,
        }),
      }
    )

    const data = await response.json()

    if (!response.ok || !data.success) {
      throw new Error(data.error || 'Unable to save payment method.')
    }

    selectedPayment.value = data.paymentMethod
    orderStatus.value = data.status
  } catch (err) {
    paymentError.value = err.message || 'Unable to save payment method.'
  } finally {
    savingPayment.value = false
  }
}

async function uploadPaymentProof() {
  proofError.value = ''
  proofSuccess.value = ''

  if (!selectedPayment.value) {
    proofError.value = 'Please select ABA Bank first.'
    return
  }

  if (!proofFile.value) {
    proofError.value = 'Please choose a payment screenshot.'
    return
  }

  const file = proofFile.value
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp']

  if (!allowedTypes.includes(file.type) || file.size > 5 * 1024 * 1024) {
    proofError.value = 'Choose a JPEG, PNG, or WebP image up to 5 MB.'
    return
  }

  uploadingProof.value = true

  try {
    const formData = new FormData()
    formData.append('orderCode', orderId.value)
    formData.append('paymentUpdateToken', paymentUpdateToken.value)
    formData.append('proof', file)

    const response = await fetch(
      '/.netlify/functions/upload-payment-proof',
      {
        method: 'POST',
        body: formData,
      }
    )

    const data = await response.json()

    if (!response.ok || !data.success) {
      throw new Error(data.error || 'Unable to upload payment proof.')
    }

    orderStatus.value = data.status
proofSuccess.value = 'Payment Submitted Successfully!'
proofFile.value = null
  } catch (err) {
    proofError.value = err.message || 'Unable to upload payment proof.'
  } finally {
    uploadingProof.value = false
  }
}
async function copyTrackingToken() {
  try {
    await navigator.clipboard.writeText(paymentUpdateToken.value)
    alert('Tracking token copied!')
  } catch (error) {
    alert('Unable to copy. Please copy the token manually.')
  }
}
</script>

<template>
  <div v-if="storeStatusLoading" class="store-closed-page">
    <h1>LOADING AFK STORE...</h1>
  </div>

  <div v-else-if="storeStatusError" class="store-closed-page">
    <h1>STORE TEMPORARILY UNAVAILABLE</h1>
    <p>Please try again later.</p>
  </div>

  <div v-else-if="!storeIsOpen" class="store-closed-page">
    <div class="closed-icon">🌙</div>
    <h1>STORE CLOSED</h1>
    <h2>ហាងយើងខ្ញុំកំពុងបិទជាបណ្ដោះអាសន្ន</h2>
    <p>សូមអភ័យទោស! បច្ចុប្បន្ននេះយើងមិនទទួលការកុម្ម៉ង់ថ្មីទេ។ សូមត្រឡប់មកពិនិត្យម្ដងទៀតនៅពេលក្រោយ។</p>
    <span>ORDERS TEMPORARILY UNAVAILABLE</span>

<div class="tracking-card">
  <h2>🔎 Track My Order</h2>
  <p>Already placed an order? Check your order status here.</p>

  <input
    v-model="trackingOrderCode"
    placeholder="Enter your Order ID (AFK-...)"
  />

  <button
    @click="trackOrder"
    :disabled="trackingLoading"
  >
    {{ trackingLoading ? 'Checking Order...' : 'Track My Order' }}
  </button>

  <p v-if="trackingError" class="error">
    {{ trackingError }}
  </p>

  <div v-if="trackedOrder" class="order-details">
    <h3>Order Found ✓</h3>
    <p>Order ID</p>
    <strong>{{ trackedOrder.order_code }}</strong>
    <p>Roblox Username</p>
    <strong>{{ trackedOrder.roblox_username }}</strong>
    <p>Package</p>
    <strong>{{ trackedOrder.package_robux }} Robux</strong>
    <p>Amount</p>
    <strong>${{ Number(trackedOrder.amount).toFixed(2) }}</strong>
    <p>Order Status</p>
    <span class="order-status">{{ trackedOrder.status }}</span>
    <div v-if="trackedOrder.status === 'Rejected'" class="rejection-remark">
  <h3>Transaction Rejected</h3>
  <p>reason :</p>
  <p>{{ trackedOrder.admin_note || 'No reason provided.' }}</p>
</div>
  </div>
</div>

  </div>

  <div v-else class="store">
    <header class="navbar">
      <a class="logo" href="#home">✦ AFK STORE</a>
      <nav>
        <a href="#home">Home</a>
        <a href="#packages">Packages</a>
        <a href="#track-order">Track Order</a>
        <a href="#payment">Payment</a>
        <a href="#support">Support</a>
      </nav>
      <span class="status">Store status: {{ storeIsOpen ? 'OPEN' : 'CLOSED' }}</span>
    </header>

    <main id="home">
    <section id="track-order" class="section">
  <div class="tracking-card">
    <h2>🔎 Track My Order</h2>
    <p>Already placed an order? Check your order status here.</p>

    <input
      v-model="trackingOrderCode"
      placeholder="Enter your Order ID (AFK-...)"
    />

    <input
      v-model="trackingToken"
      type="password"
      placeholder="Enter your private tracking token"
    />

    <button @click="trackOrder" :disabled="trackingLoading">
      {{ trackingLoading ? 'Checking Order...' : 'Track My Order' }}
    </button>

    <p v-if="trackingError" class="error">
      {{ trackingError }}
    </p>

    <div v-if="trackedOrder" class="order-details">
      <h3>Order Found ✓</h3>

      <p>Order ID</p>
      <strong>{{ trackedOrder.order_code }}</strong>

      <p>Roblox Username</p>
      <strong>{{ trackedOrder.roblox_username }}</strong>

      <p>Package</p>
      <strong>{{ trackedOrder.package_robux }} Robux</strong>

      <p>Amount</p>
      <strong>${{ Number(trackedOrder.amount).toFixed(2) }}</strong>

      <p>Order Status</p>
      <span class="order-status">{{ trackedOrder.status }}</span>

      <div v-if="trackedOrder.status === 'Rejected'" class="rejection-remark">
        <h3>Transaction Rejected</h3>
        <p>reason :</p>
        <p>{{ trackedOrder.admin_note || 'No reason provided.' }}</p>
      </div>
    </div>
  </div>
</section>
      <section class="hero">
        <div class="hero-left">
          <h1>LEVEL UP<br><span>YOUR GAME</span></h1>
          <p>A colorful, easy-to-use storefront for your gaming experience.</p>

          <div class="chips">
            <span>⚡ Simple experience</span>
            <span>🛡️ Clear order status</span>
            <span>🎧 Friendly support</span>
          </div>

          <div class="player-card">
            <span class="player-label">✦ AFK PLAYER</span>

            <div v-if="account" class="player-profile">
              <img :src="account.avatarUrl" alt="Roblox avatar" />
              <h2>{{ account.displayName }}</h2>
              <p>@{{ account.username }}</p>
              <small>Roblox User ID: {{ account.id }}</small>
            </div>

            <div v-else class="default-player">
              <div class="player-icon">🎮</div>
              <h2>YOUR NEXT LEVEL</h2>
              <p>Search your Roblox username to appear here.</p>
            </div>

            <span class="level-tag">LEVEL UP! ⚡</span>
          </div>
        </div>

        <div class="search-card">
          <h2>Find Your Roblox Account</h2>
          <p>Enter your Roblox username. You can type it with or without @.</p>

          <input
            v-model="username"
            placeholder="Enter Roblox username"
            @keyup.enter="searchAccount"
          />

          <button @click="searchAccount" :disabled="loading">
            {{ loading ? 'Searching...' : '⌕ Search Account' }}
          </button>

          <small>Never enter your Roblox password.</small>

          <p v-if="error" class="error">{{ error }}</p>

        </div>
      </section>

      <section id="packages" class="section">
        <h2>Choose Your Robux Package</h2>
        <div class="packages">
          <div
  v-for="item in [50, 100, 200, 300, 400, 500, 1000]"
  :key="item"
  class="package"
  :class="{ selected: selectedPackage === item }"
  @click="selectedPackage = item"
>
            <span class="coin">R$</span>
            <h3>{{ item }} Robux</h3>
            <p>${{ (item / 100).toFixed(2) }}</p>
            <small>Available preview</small>
          </div>
        </div>
        <div v-if="selectedPackage" class="selected-package">
  <h3>Selected Package</h3>
  <p>{{ selectedPackage.toLocaleString() }} Robux</p>
  <strong>${{ (selectedPackage / 100).toFixed(2) }}</strong>
  <button
  @click="continueToOrder"
  :disabled="savingOrder"
>
  {{ savingOrder ? 'Creating Order...' : 'Continue' }}
</button>

<p v-if="orderError" role="alert" class="error">
  {{ orderError }}
</p>
</div>
      </section>

<section v-if="showOrderConfirmation" class="section">
  <div class="selected-package">
    <h2>Complete Your Payment</h2>

    <div class="player-profile">
      <img :src="account.avatarUrl" alt="Roblox Avatar" />
      <h2>{{ account.displayName }}</h2>
      <p>@{{ account.username }}</p>
    </div>

    <div class="order-details">
      <p>Order ID</p>
      <strong>{{ orderId }}</strong>
      <p>Order Status</p>
      <span class="order-status">{{ orderStatus }}</span>
    </div>

    <h3>Order Summary</h3>
    <p>{{ selectedPackage }} Robux</p>
    <strong>
      ${{ (selectedPackage / 100).toFixed(2) }}
    </strong>

<div class="payment-selection">
  <h3>Choose Your Payment Method</h3>

  <button
  :class="{ selected: selectedPayment === 'ABA Bank' }"
  @click="selectPaymentMethod('ABA Bank')"
  :disabled="savingPayment"
>
  {{ savingPayment ? 'Saving...' : '🏦 ABA Bank' }}
</button>

  <button disabled class="coming-soon">
  📱 KHQR — Coming Soon
</button>
<p v-if="paymentError" role="alert" class="error">
  {{ paymentError }}
</p>
  
<div v-if="selectedPayment" class="payment-selected">
  <p>Selected Payment Method</p>
  <strong>{{ selectedPayment }}</strong>

  <div v-if="orderStatus === 'Pending Payment'">
    <div v-if="selectedPayment === 'ABA Bank'" class="aba-payment-guide">
  <h3>Scan to Pay with ABA</h3>

  <p class="payment-amount">
    Amount to pay:
    <strong>${{ (selectedPackage / 100).toFixed(2) }}</strong>
  </p>

  <img
    src="/aba-qr.png"
    alt="AFK STORE ABA payment QR"
    class="aba-qr-image"
  />

  <p>Scan this QR using your ABA app and pay the exact amount above.</p>
  <p>After payment, upload your payment screenshot below.</p>
</div>

    <div v-if="selectedPayment === 'ABA Bank'">
  <input
    type="file"
    accept="image/jpeg,image/png,image/webp"
    @change="proofFile = $event.target.files?.[0] || null"
  />

  <button
    @click="uploadPaymentProof"
    :disabled="uploadingProof"
  >
    {{ uploadingProof ? 'Uploading...' : 'Upload Payment Proof' }}
  </button>
</div>

    <p v-if="proofError" class="error">
      {{ proofError }}
    </p>
  </div>

  <div v-else-if="orderStatus === 'Pending Verification'">
    <h3>✓ Payment Proof Submitted</h3>
    <p>Your payment is waiting for admin verification.</p>
    <strong>Pending Verification</strong>
    </div>
</div>
</div>

<button @click="showOrderConfirmation = false">
  Back to Packages
</button>
  </div>
</section>
      
<section id="payment" class="section">
  <h2>Payment Information</h2>
  <p>
    Choose your payment method after confirming your Robux order.
  </p>
  <div class="payment-info">
    <div>
      <strong>🏦 ABA Bank</strong>
      <p>Currently available for payment proof submission.</p>
    </div>
    <div>
      <strong>📱 KHQR</strong>
      <p>Coming Soon — stay tuned!</p>
    </div>
  </div>
</section>


      <section id="support" class="section">
        <h2>AFK Store Support</h2>
        <p>Customer support information coming soon.</p>
      </section>
    </main>

    <footer>✦ AFK STORE · Homepage Preview · 2026</footer>
  </div>
</template>


<style>
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, sans-serif; background: #08091d; color: white; }
.store { min-height: 100vh; background: #08091d; }
.navbar { min-height: 76px; padding: 18px 7%; display: flex; align-items: center; justify-content: space-between; gap: 20px; background: #0c0c24; border-bottom: 1px solid #292747; }
.logo { color: white; font-size: 25px; font-weight: 900; text-decoration: none; }
nav { display: flex; gap: 28px; }
nav a { color: #dddaf2; text-decoration: none; font-weight: bold; }
.status { color: #65edc2; border: 1px solid #168c75; border-radius: 30px; padding: 12px 18px; font-size: 13px; }
.hero { padding: 75px 7%; display: grid; grid-template-columns: 1.1fr .9fr; gap: 55px; align-items: center; background: radial-gradient(circle at 5% 20%, #172f68, transparent 42%), radial-gradient(circle at 95% 30%, #50105b, transparent 45%); }
.hero-left h1 { font-size: clamp(48px, 6vw, 86px); line-height: .98; margin: 0 0 24px; font-weight: 950; }
.hero-left h1 span { background: linear-gradient(90deg, #4bd9ff, #a15cff, #f14acb); color: transparent; background-clip: text; }
.hero-left > p, .search-card > p { color: #c3c5e7; line-height: 1.7; font-size: 18px; }
.chips { display: flex; flex-wrap: wrap; gap: 10px; margin: 28px 0; }
.chips span { padding: 13px 17px; border: 1px solid #414166; background: #ffffff0b; border-radius: 30px; font-size: 13px; }
.player-card, .search-card { border: 1px solid #8750c7; background: #ffffff0c; border-radius: 28px; padding: 30px; }
.player-card { min-height: 330px; position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; margin-top: 45px; }
.player-label, .level-tag { position: absolute; padding: 13px 17px; border: 1px solid #51416e; border-radius: 18px; background: #17152e; font-weight: bold; color: #65dfff; }
.player-label { top: 18px; left: 18px; }
.level-tag { bottom: 15px; right: 18px; color: #ff72d9; }
.default-player, .player-profile { text-align: center; }
.player-icon { font-size: 75px; }
.player-profile {
  width: 100%;
  text-align: center;
  padding: 35px 0 30px;
  position: relative;
  z-index: 1;
}

.player-profile img {
  width: 115px;
  height: 115px;
  border-radius: 22px;
  object-fit: cover;
  border: 2px solid #8750c7;
  box-shadow: 0 8px 25px #00000055;
}

.player-profile h2 {
  color: #ffffff;
  font-size: 24px;
  margin: 14px 0 6px;
}

.player-profile p {
  color: #65dfff;
  margin: 5px 0;
}

.player-profile small {
  display: block;
  color: #bfc5e8;
  margin-top: 8px;
  font-size: 12px;
}

.level-tag {
  z-index: 2;
}
.search-card h2 { font-size: 28px; }
.search-card input { width: 100%; padding: 19px; border: 1px solid #9a55e7; border-radius: 16px; background: #0c102a; color: white; font-size: 17px; margin: 12px 0; }
.search-card button { width: 100%; padding: 18px; border: 0; border-radius: 16px; background: linear-gradient(90deg, #6535ff, #d522d0); color: white; font-size: 18px; font-weight: bold; cursor: pointer; }
.search-card button:disabled { opacity: .6; }
.search-card > small { display: block; margin-top: 13px; color: #bfc5e8; }
.error { color: #ff829e !important; }
.account-result { margin-top: 22px; padding: 17px; border: 1px solid #12d9a3; border-radius: 18px; display: flex; align-items: center; gap: 15px; background: #102337; }
.account-result img { width: 65px; height: 65px; border-radius: 15px; object-fit: cover; }
.account-result p, .account-result small { color: #c0c7e8; margin: 5px 0; }
.check { margin-left: auto; color: #19e4a7; font-size: 28px; }
.section { padding: 55px 7%; }
.section h2 { font-size: 30px; }
.packages { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; }
.package { padding: 25px; border: 1px solid #51416e; border-radius: 20px; background: #17152e; text-align: center; }
.coin { display: inline-grid; place-items: center; width: 48px; height: 48px; border-radius: 50%; background: #ffc83d; color: #654000; font-weight: 900; }
.package p { color: #f5b9ff; }
.package small, footer { color: #aaaed1; }
footer { padding: 30px; text-align: center; border-top: 1px solid #292747; }
@media (max-width: 800px) {
  .navbar { flex-wrap: wrap; }
  nav { order: 3; width: 100%; flex-wrap: wrap; gap: 15px; }
  .hero { grid-template-columns: 1fr; padding: 45px 6%; }
  .packages { grid-template-columns: repeat(2, 1fr); }
}
@media (max-width: 450px) {
  .packages { grid-template-columns: 1fr; }
  .search-card, .player-card { padding: 22px; }
}

/* AFK Store heading color improvements */
.hero-left h1 {
  color: #ffffff;
}

.search-card h2,
.section h2,
.default-player h2 {
  color: #ffffff;
}

/* AFK PLAYER spacing improvement */
.default-player {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.player-icon {
  font-size: 75px;
  line-height: 1;
}

.default-player h2 {
  margin: 0;
}

.default-player p {
  margin: 0;
}
.package {
  cursor: pointer;
  transition: border-color 0.2s, transform 0.2s, box-shadow 0.2s;
}

.package:hover {
  transform: translateY(-4px);
}

.package.selected {
  border: 2px solid #a15cff;
  box-shadow: 0 0 20px #a15cff66;
  background: #21183e;
}

.selected-package {
  margin-top: 25px;
  padding: 25px;
  text-align: center;
  border: 1px solid #8750c7;
  border-radius: 20px;
  background: #17152e;
}

.selected-package h3 {
  color: white;
}

.selected-package p {
  color: #65dfff;
  font-size: 22px;
}

.selected-package strong {
  color: #ff72d9;
  font-size: 24px;
}

.selected-package button {
  display: block;
  width: 100%;
  margin-top: 20px;
  padding: 15px;
  border: 0;
  border-radius: 12px;
  background: linear-gradient(90deg, #6535ff, #d522d0);
  color: white;
  font-weight: bold;
  cursor: pointer;
}

.order-details {
  margin: 20px 0;
  padding: 18px;
  border: 1px solid #8750c7;
  border-radius: 16px;
  background: #0c102a;
  text-align: left;
}

.order-details p {
  color: #aaaed1;
  margin: 8px 0;
}

.order-details strong {
  color: #65dfff;
  word-break: break-all;
}

.order-status {
  display: inline-block;
  padding: 7px 12px;
  border-radius: 20px;
  background: #45351b;
  color: #ffd166;
  font-weight: bold;
}

.payment-selection {
  margin-top: 25px;
  padding: 20px;
  border: 1px solid #8750c7;
  border-radius: 16px;
  background: #0c102a;
}

.payment-selection h3 {
  color: white;
}

.payment-selection button {
  width: 100%;
  padding: 15px;
  margin-top: 12px;
  border: 1px solid #8750c7;
  border-radius: 12px;
  background: #17152e;
  color: white;
  font-weight: bold;
  cursor: pointer;
}

.payment-selection button.selected {
  border: 2px solid #a15cff;
  background: #30204f;
}

.payment-selected {
  margin-top: 18px;
  color: #65dfff;
}

.payment-info {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 18px;
  margin-top: 25px;
}

.payment-info > div {
  padding: 22px;
  border: 1px solid #8750c7;
  border-radius: 18px;
  background: #17152e;
}

.payment-info strong {
  color: #65dfff;
  font-size: 18px;
}

.payment-info p {
  color: #c3c5e7;
  line-height: 1.6;
}

@media (max-width: 600px) {
  .payment-info {
    grid-template-columns: 1fr;
  }
}
.store-closed-page {
  min-height: 100vh;
  width: 100%;
  background: #101a19;
  color: #ffffff;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 35px 20px;
}

.closed-icon {
  font-size: 42px;
  margin-bottom: 18px;
  color: #ffd166;
}

.store-closed-page h1 {
  font-size: 30px;
  margin: 0 0 18px;
}

.store-closed-page h2 {
  color: #d5d5d5;
  font-size: 23px;
  margin-bottom: 15px;
}

.store-closed-page p {
  color: #bfc5c4;
  line-height: 1.8;
  max-width: 850px;
}

.store-closed-page span {
  margin-top: 15px;
  padding: 7px 12px;
  border-radius: 20px;
  background: #382225;
  color: #ff7272;
  font-weight: bold;
  font-size: 14px;
}

/* Customer Order Tracking Card */
.tracking-card {
  width: 100%;
  max-width: 520px;
  margin-top: 35px;
  padding: 28px;
  border: 1px solid #8750c7;
  border-radius: 22px;
  background: #17152e;
  box-shadow: 0 12px 35px #00000055;
  text-align: left;
}

.tracking-card h2 {
  color: #ffffff;
  text-align: center;
  margin-top: 0;
}

.tracking-card p {
  color: #c3c5e7;
}

.tracking-card input {
  width: 100%;
  padding: 15px;
  margin: 10px 0;
  border: 1px solid #8750c7;
  border-radius: 12px;
  background: #0c102a;
  color: white;
  font-size: 15px;
}

.tracking-card button {
  width: 100%;
  padding: 16px;
  margin-top: 12px;
  border: 0;
  border-radius: 12px;
  background: linear-gradient(90deg, #6535ff, #d522d0);
  color: white;
  font-weight: bold;
  font-size: 16px;
  cursor: pointer;
}

.tracking-card button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.tracking-card .order-details {
  margin-top: 22px;
}

@media (max-width: 600px) {
  .tracking-card {
    padding: 20px;
  }
}

</style>
