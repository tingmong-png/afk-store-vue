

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
  error.value = ''
  loading.value = true

  try {
    // Step 1: Sign in with Supabase
    const { data, error: loginError } =
      await supabase.auth.signInWithPassword({
        email: email.value.trim(),
        password: password.value
      })

    if (loginError) throw loginError

    const accessToken = data.session?.access_token

    if (!accessToken) {
      throw new Error('No login session found.')
    }

    // Step 2: Verify admin permission on the server
    const response = await fetch(
      '/.netlify/functions/admin-check',
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`
        }
      }
    )

    const result = await response.json()

    if (!response.ok || !result.isAdmin) {
      await supabase.auth.signOut()
      throw new Error('Access denied. Admin account required.')
    }

    // Step 3: Admin verified
    adminAccessToken.value = accessToken
    isAdminVerified.value = true

  } catch (err) {
    error.value = err.message || 'Login failed.'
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
          required
        />

        <input
          v-model="password"
          type="password"
          placeholder="Password"
          required
        />

        <button type="submit" :disabled="loading">
          {{ loading ? 'Signing in...' : 'Sign In' }}
        </button>
      </form>

      <p v-if="error" class="error">{{ error }}</p>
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
}

.login-card h1 {
  color: #65dfff;
}

.login-card p {
  color: #c3c5e7;
}

.login-card input,
.login-card button {
  width: 100%;
  padding: 15px;
  margin-top: 15px;
  border-radius: 12px;
}

.login-card input {
  border: 1px solid #8750c7;
  background: #0c102a;
  color: white;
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
}

.error {
  color: #ff829e !important;
}
</style>
