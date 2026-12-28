<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import CategoryList from './components/CategoryList.vue'
import CategoryCreateFlow from './components/CategoryCreateFlow.vue'
import LoginForm from './components/LoginForm.vue'
import { getSession, logout } from './api/auth'
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()
const isHistoryRoute = computed(() => ['history', 'history-detail'].includes(route.name))
const isAdminRoute = computed(() => isHistoryRoute.value || route.name === 'loan-create')
const account = ref(null)
const loading = ref(true)
const signingOut = ref(false)
const message = ref('')
const page = ref('home')
const menu = ref(null)
const isAdmin = computed(() => account.value?.role === 'admin')
const adminSections = ['Sách', 'Bạn đọc', 'Mượn sách', 'Sổ cái', 'Lịch sử mượn']
const readerSections = ['Tra cứu sách', 'Sách của tôi', 'Hồ sơ']
const adminRoutes = { 'Mượn sách': 'loan-create', 'Lịch sử mượn': 'history' }

watch([() => route.fullPath, () => account.value?.role, loading], () => {
  if (loading.value || isAdmin.value || !isAdminRoute.value) return
  // Đặc tả No11: bạn đọc mở màn hình của thủ thư thì về màn hình ĐĂNG NHẬP (không hủy phiên).
  if (account.value && route.name === 'loan-create') {
    account.value = null
    message.value = 'Bạn không có quyền truy cập chức năng này. Vui lòng đăng nhập bằng tài khoản thủ thư.'
  }
  page.value = 'home'
  router.replace({ name: 'home' })
}, { immediate: true })

function setAccount(user) {
  account.value = user
  if (!user || (user.role !== 'admin' && isAdminRoute.value)) router.replace({ name: 'home' })
  page.value = 'home'
  message.value = ''
}

function goHome() {
  page.value = 'home'
  router.push({ name: 'home' })
}

function expireSession() {
  setAccount(null)
  message.value = 'Phiên đăng nhập đã thay đổi hoặc hết hạn. Vui lòng đăng nhập lại.'
}

function closeMenu(event) {
  if (menu.value && !menu.value.contains(event.target)) {
    menu.value.open = false
  }
}

async function signOut() {
  signingOut.value = true
  try {
    await logout()
    setAccount(null)
  } catch {
    message.value = 'Đăng xuất thất bại. Vui lòng thử lại.'
  } finally {
    signingOut.value = false
  }
}

onMounted(async () => {
  document.addEventListener('click', closeMenu)
  window.addEventListener('access-denied', expireSession)
  try {
    const data = await getSession()
    setAccount(data.user)
  } catch {
    message.value = 'Không thể kiểm tra phiên đăng nhập. Hãy kiểm tra kết nối API.'
  } finally {
    loading.value = false
  }
})

onUnmounted(() => {
  document.removeEventListener('click', closeMenu)
  window.removeEventListener('access-denied', expireSession)
})
</script>

<template>
  <main class="layout">
    <p v-if="message" role="alert">{{ message }}</p>
    <p v-if="loading" role="status">Đang kiểm tra phiên…</p>
    <LoginForm v-else-if="!account" @authenticated="setAccount" />
    <template v-else>
      <header class="topbar">
        <div>
          <h1>Thư viện · Team 24</h1>
          <p class="topbar-subtitle">{{ isAdmin ? 'Thủ thư' : 'Bạn đọc' }}</p>
        </div>
        <details ref="menu" @keydown.esc="menu.open = false">
          <summary>
            <img v-if="account.avatar" :src="'/web/avatar/' + encodeURIComponent(account.avatar)" alt="" />
            <span v-else class="avatar" aria-hidden="true"></span>
            {{ account.login_id || account.name }}
          </summary>
          <div class="card account-menu">
            <small>Đăng nhập lúc {{ account.logged_in_at }}</small>
            <button v-if="!isAdmin" class="btn" disabled>Hồ sơ</button>
            <button class="btn" :disabled="signingOut" @click="signOut">Đăng xuất</button>
          </div>
        </details>
      </header>

      <nav v-if="page === 'home' && !isAdminRoute" class="card sections" aria-label="Chức năng thư viện">
        <button v-if="isAdmin" class="btn btn-primary" @click="page = 'list'">Thể loại</button>
        <button v-for="label in isAdmin ? adminSections : readerSections" :key="label" class="btn"
          :disabled="!isAdmin || !adminRoutes[label]"
          @click="router.push({ name: adminRoutes[label] })">
          {{ label }}
        </button>
      </nav>
      <template v-else-if="isAdmin && isHistoryRoute">
        <nav class="nav-tabs" aria-label="Lịch sử mượn">
          <button class="tab-btn" @click="goHome">Trang chủ</button>
        </nav>
        <div class="no13-scope"><RouterView /></div>
      </template>
      <template v-else-if="isAdmin && isAdminRoute">
        <nav class="nav-tabs" aria-label="Mượn sách">
          <button class="tab-btn" @click="goHome">Trang chủ</button>
        </nav>
        <RouterView />
      </template>
      <template v-else-if="isAdmin">
        <nav class="nav-tabs" aria-label="Quản lý thể loại">
          <button class="tab-btn" @click="page = 'home'">Trang chủ</button>
          <button class="tab-btn" :class="{ active: page === 'list' }" @click="page = 'list'">Thể loại</button>
          <button class="tab-btn" :class="{ active: page === 'create' }" @click="page = 'create'">Thêm thể loại</button>
        </nav>
        <CategoryList v-if="page === 'list'" @go-create="page = 'create'" />
        <CategoryCreateFlow v-else @back-to-list="page = 'list'" />
      </template>
    </template>
  </main>
</template>

<style scoped>
details {
  position: relative;
}

summary {
  cursor: pointer;
}

.avatar, img {
  display: inline-block;
  vertical-align: middle;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  object-fit: cover;
}

.avatar {
  background:
    radial-gradient(circle at 50% 34%, #64748b 5px, transparent 5.5px),
    radial-gradient(circle at 50% 95%, #64748b 11px, #e2e8f0 11.5px);
}

.account-menu {
  position: absolute;
  right: 0;
  z-index: 1;
  margin-top: 8px;
  display: grid;
  gap: 12px;
  min-width: 230px;
  box-shadow: 0 8px 20px #17255412;
}

.sections, .nav-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
</style>
