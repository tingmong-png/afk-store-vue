
<script setup>
import { ref } from 'vue'
import { supabase } from './supabase'
import AdminDashboard from './AdminDashboard.vue'

const email = ref('')
const password = ref('')
const loading = ref(false)
const error = ref('')
const isAdminVerified = ref(false)
const adminAccessToken = ref('')

async function login() {
  if (loading.value) return

  error.value = ''
  loading.value = true

  try {
    // 1. Authenticate with Supabase
    const { data, error: loginError } =
      await supabase.auth.signInWithPassword({
        email: email.value.trim(),
        password: password.value
      })

    if (loginError) throw loginError

    const accessToken = data.session?.access_token

    if (!accessToken || !data.user) {
      throw new Error('Login session not found. Please try again.')
    }

    // 2. Verify admin permission on Netlify
    const response = await fetch(
      '/.netlify/functions/admin-check',
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json'
        }
      }
    )

    // Safely read server response
    let result

    try {
      result = await response.json()
    } catch {
      throw new Error('Invalid server response. Please try again.')
    }

    if (!response.ok) {
      throw new Error(
        result.message || 'Could not verify admin permission.'
      )
    }

    if (result.isAdmin !== true) {
      throw new Error('Access denied. Admin account required.')
    }

    // 3. Admin successfully verified
    adminAccessToken.value = accessToken
    isAdminVerified.value = true

    // Clear password from the login form
    password.value = ''

  } catch (err) {
    // Remove any partially authenticated state
    adminAccessToken.value = ''
    isAdminVerified.value = false

    // Sign out after failed verification
    await supabase.auth.signOut().catch(() => {})

    error.value =
      err.message || 'Login failed. Please try again.'

  } finally {
    loading.value = false
  }
}
</script>

<template>
  <AdminDashboard
    v-if="isAdminVerified"
    :access-token="adminAccessToken"
  />

  <div v-else class="admin-login">
    <div class="login-card">

      <h1>✦ AFK STORE</h1>
      <h2>Admin Login</h2>
      <p>Sign in to manage your store.</p>

      <form @submit.prevent="login">

        <input
          v-model="email"
          type="email"
          placeholder="Admin email"
          autocomplete="username"
          required
          :disabled="loading"
        />

        <input
          v-model="password"
          type="password"
          placeholder="Password"
          autocomplete="current-password"
          required
          :disabled="loading"
        />

        <button type="submit" :disabled="loading">
          {{ loading ? 'Verifying Admin...' : 'Sign In' }}
        </button>

      </form>

      <p v-if="error" class="error">
        {{ error }}
      </p>

      <p class="security-note">
        ✦ Secure Admin Access
      </p>

    </div>
  </div>
</template>

<style scoped>
.admin-login {
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: #08091d;
  color: white;
  padding: 20px;
}

.login-card {
  width: 100%;
  max-width: 420px;
  padding: 35px;
  border: 1px solid #8750c7;
  border-radius: 22px;
  background: #17152e;
  text-align: center;
  box-shadow: 0 15px 50px #0006;
}

.login-card h1 {
  color: #65dfff;
}

.login-card p {
  color: #c3c5e7;
}

.login-card input,
.login-card button {
  box-sizing: border-box;
  width: 100%;
  padding: 15px;
  margin-top: 15px;
  border-radius: 12px;
}

.login-card input {
  border: 1px solid #8750c7;
  background: #0c102a;
  color: white;
  outline: none;
}

.login-card input:focus {
  border-color: #65dfff;
}

.login-card button {
  border: 0;
  background: linear-gradient(90deg, #6535ff, #d522d0);
  color: white;
  font-weight: bold;
  cursor: pointer;
}

.login-card button:disabled {
  opacity: .6;
  cursor: not-allowed;
}

.error {
  color: #ff829e !important;
  margin-top: 18px;
}

.security-note {
  font-size: 12px;
  margin-top: 25px;
  opacity: .7;
}
</style>
