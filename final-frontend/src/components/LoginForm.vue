<script setup>
import { ref } from 'vue'
import { login } from '../api/auth'

const emit = defineEmits(['authenticated'])
const username = ref('')
const password = ref('')
const errors = ref({})
const message = ref('')
const busy = ref(false)

async function submit() {
  if (busy.value) return
  busy.value = true
  errors.value = {}
  message.value = ''
  try {
    const data = await login(username.value, password.value)
    emit('authenticated', data.user)
  } catch (error) {
    errors.value = error.errors || {}
    message.value = error.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form class="card login" novalidate @submit.prevent="submit">
    <div>
      <p class="library-name">Thư viện · Team 24</p>
      <h1>Đăng nhập</h1>
    </div>
    <p v-if="message" class="alert alert-error" role="alert">{{ message }}</p>
    <label>
      Email hoặc mã thủ thư
      <span v-if="errors.login" class="field-error">{{ errors.login }}</span>
      <input v-model.trim="username" class="input" name="login" autocomplete="username" required />
    </label>
    <label>
      Mật khẩu
      <span v-if="errors.password" class="field-error">{{ errors.password }}</span>
      <input v-model="password" class="input" name="password" type="password"
             autocomplete="current-password" required />
    </label>
    <button class="btn btn-primary" :disabled="busy">
      {{ busy ? 'Đang đăng nhập…' : 'Đăng nhập' }}
    </button>
  </form>
</template>

<style scoped>
.login {
  display: grid;
  gap: 20px;
  max-width: 420px;
  margin: 12vh auto 0;
  padding: clamp(20px, 5vw, 36px);
  box-shadow: 0 12px 40px #1725540a;
}

.library-name {
  margin: 0;
  color: #1d4ed8;
  font-weight: 600;
}

h1 {
  margin: 4px 0 0;
  font-size: 1.7rem;
}

label {
  display: grid;
  gap: 6px;
  font-weight: 500;
}
</style>
