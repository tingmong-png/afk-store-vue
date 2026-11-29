
import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import Admin from './Admin.vue'

const isAdminPage = window.location.pathname === '/admin'

createApp(isAdminPage ? Admin : App).mount('#app')
