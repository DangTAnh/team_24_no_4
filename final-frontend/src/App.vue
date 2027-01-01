<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import LoginForm from './components/LoginForm.vue'
import { getSession, logout } from './api/auth'
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()

const isHistoryRoute = computed(() => ['history', 'history-detail'].includes(route.name))
const isCategoryRoute = computed(() => ['categories', 'category-create', 'category-edit'].includes(route.name))
const isBookRoute = computed(() => ['books', 'book-create'].includes(route.name))
const isAdminRoute = computed(() => isHistoryRoute.value || isCategoryRoute.value || isBookRoute.value)

const account = ref(null)
const loading = ref(true)
const signingOut = ref(false)
const message = ref('')
const menu = ref(null)
const isAdmin = computed(() => account.value?.role === 'admin')

const adminSections = [
  { label: 'Thể loại', routeName: 'categories', primary: true },
  { label: 'Sách', routeName: 'books', primary: true },
  { label: 'Bạn đọc', routeName: null },
  { label: 'Mượn sách', routeName: null },
  { label: 'Sổ cái', routeName: null },
  { label: 'Lịch sử mượn', routeName: 'history' },
]
const readerSections = ['Tra cứu sách', 'Sách của tôi', 'Hồ sơ']

watch([() => route.fullPath, () => account.value?.role, loading], () => {
  if (loading.value || isAdmin.value || !isAdminRoute.value) return
  router.replace({ name: 'home' })
}, { immediate: true })

function setAccount(user) {
  account.value = user
  if (!user || (user.role !== 'admin' && isAdminRoute.value)) {
    router.replace({ name: 'home' })
  }
  message.value = ''
}

function goHome() {
  router.push({ name: 'home' })
}

function goSection(section) {
  if (!section.routeName) return
  router.push({ name: section.routeName })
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

      <nav v-if="!isAdminRoute" class="card sections" aria-label="Chức năng thư viện">
        <template v-if="isAdmin">
          <button
            v-for="section in adminSections"
            :key="section.label"
            class="btn"
            :class="{ 'btn-primary': section.primary }"
            :disabled="!section.routeName"
            @click="goSection(section)"
          >
            {{ section.label }}
          </button>
        </template>
        <template v-else>
          <button v-for="label in readerSections" :key="label" class="btn" disabled>
            {{ label }}
          </button>
        </template>
      </nav>
      <template v-else-if="isAdmin && isHistoryRoute">
        <nav class="nav-tabs" aria-label="Lịch sử mượn">
          <button class="tab-btn" @click="goHome">Trang chủ</button>
        </nav>
        <div class="no13-scope"><RouterView /></div>
      </template>
      <template v-else-if="isAdmin && isCategoryRoute">
        <nav class="nav-tabs" aria-label="Quản lý thể loại">
          <button class="tab-btn" @click="goHome">Trang chủ</button>
          <button
            class="tab-btn"
            :class="{ active: route.name === 'categories' }"
            @click="router.push({ name: 'categories' })"
          >
            Thể loại
          </button>
          <button
            class="tab-btn"
            :class="{ active: route.name === 'category-create' }"
            @click="router.push({ name: 'category-create' })"
          >
            Thêm thể loại
          </button>
          <button
            v-if="route.name === 'category-edit'"
            class="tab-btn active"
            type="button"
          >
            Sửa thể loại
          </button>
        </nav>
        <RouterView />
      </template>
      <template v-else-if="isAdmin && isBookRoute">
        <nav class="nav-tabs" aria-label="Quản lý sách">
          <button class="tab-btn" @click="goHome">Trang chủ</button>
          <button
            class="tab-btn"
            :class="{ active: route.name === 'books' }"
            @click="router.push({ name: 'books' })"
          >
            Sách
          </button>
          <button
            class="tab-btn"
            :class="{ active: route.name === 'book-create' }"
            @click="router.push({ name: 'book-create' })"
          >
            Thêm sách
          </button>
        </nav>
        <RouterView />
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
