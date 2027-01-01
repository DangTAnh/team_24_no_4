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
  <form class="blk login" novalidate @submit.prevent="submit">
    <div class="login-brand">
      <span class="login-system">No4 · Quản lý thư viện</span>
      <h1>ĐĂNG NHẬP</h1>
    </div>

    <p v-if="message" class="alert alert-error" role="alert">{{ message }}</p>

    <div class="fr login-fr">
      <label for="login-username">Người dùng</label>
      <div class="ctl">
        <input
          id="login-username"
          v-model.trim="username"
          class="input"
          :class="{ 'has-error': Boolean(errors.login) }"
          name="login"
          placeholder="Email bạn đọc hoặc mã thủ thư"
          autocomplete="username"
          required
        />
        <span v-if="errors.login" class="field-error">{{ errors.login }}</span>
      </div>
    </div>

    <div class="fr login-fr">
      <label for="login-password">Mật khẩu</label>
      <div class="ctl">
        <input
          id="login-password"
          v-model="password"
          class="input"
          :class="{ 'has-error': Boolean(errors.password) }"
          name="password"
          type="password"
          autocomplete="current-password"
          required
        />
        <span v-if="errors.password" class="field-error">{{ errors.password }}</span>
      </div>
    </div>

    <div class="btns">
      <button class="btn btn-primary login-submit" :disabled="busy">
        {{ busy ? 'Đang đăng nhập…' : 'Đăng nhập' }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.login {
  max-width: 520px;
  margin: 11vh auto 0;
  padding: 22px 28px 26px;
  border-top: 4px solid var(--sky);
}

.login-brand {
  margin-bottom: 18px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--line);
}

.login-system {
  display: block;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-subtle);
  letter-spacing: 0.03em;
}

.login-brand h1 {
  margin: 3px 0 0;
  font-size: 18px;
  color: var(--sky-d);
}

.login-fr {
  grid-template-columns: 120px minmax(0, 1fr);
}

.login-submit {
  min-width: 140px;
  padding: 7px 22px;
}

@media (max-width: 540px) {
  .login-fr {
    grid-template-columns: 1fr;
  }
}
</style>
