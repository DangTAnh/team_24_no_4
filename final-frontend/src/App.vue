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

const screenTitle = computed(() => {
  const titles = {
    home: isAdmin.value ? 'Trang chủ thủ thư' : 'Trang chủ bạn đọc',
    categories: 'Thể loại › Tìm kiếm',
    'category-create': 'Thể loại › Đăng ký',
    'category-edit': 'Thể loại › Sửa',
    books: 'Sách › Tìm kiếm',
    'book-create': 'Sách › Đăng ký',
    history: 'Lịch sử mượn',
    'history-detail': 'Lịch sử mượn › Chi tiết',
  }
  return titles[route.name] || 'Quản lý thư viện'
})

const adminMenuGroups = [
  {
    heading: 'Danh mục thể loại',
    items: [
      { label: 'Thể loại', routeName: 'categories' },
      { label: 'Thêm thể loại', routeName: 'category-create' },
    ],
  },
  {
    heading: 'Kho sách',
    items: [
      { label: 'Sách', routeName: 'books' },
      { label: 'Thêm sách', routeName: 'book-create' },
    ],
  },
  {
    heading: 'Người dùng',
    items: [
      { label: 'Bạn đọc', routeName: null },
      { label: 'Thêm bạn đọc', routeName: null },
    ],
  },
  {
    heading: 'Mượn / trả',
    items: [
      { label: 'Mượn sách', routeName: null },
      { label: 'Sổ cái', routeName: null },
    ],
  },
  {
    heading: 'Thống kê & lịch sử',
    items: [{ label: 'Lịch sử mượn', routeName: 'history' }],
  },
]

const readerMenuGroups = [
  {
    heading: 'Kho sách',
    items: [{ label: 'Tra cứu sách', routeName: null }],
  },
  {
    heading: 'Mượn sách',
    items: [{ label: 'Sách của tôi', routeName: null }],
  },
  {
    heading: 'Tài khoản',
    items: [{ label: 'Hồ sơ', routeName: null }],
  },
]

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

function goSection(item) {
  if (!item.routeName) return
  router.push({ name: item.routeName })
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
    <p v-if="message" class="alert alert-error" role="alert">{{ message }}</p>
    <p v-if="loading" class="blk" role="status">Đang kiểm tra phiên…</p>
    <LoginForm v-else-if="!account" @authenticated="setAccount" />
    <template v-else>
      <header class="topbar">
        <div class="topbar-brand">
          <div>
            <h1>No4 · Quản lý thư viện</h1>
            <p class="topbar-subtitle">
              <span class="role-pill" :class="{ user: !isAdmin }">
                {{ isAdmin ? 'Thủ thư' : 'Bạn đọc' }}
              </span>
              <span style="margin-left: 8px">{{ screenTitle }}</span>
            </p>
          </div>
        </div>
        <details ref="menu" class="account-dropdown" @keydown.esc="menu.open = false">
          <summary class="account-trigger">
            <img
              v-if="account.avatar"
              :src="'/web/avatar/' + encodeURIComponent(account.avatar)"
              alt=""
            />
            <span v-else class="avatar" aria-hidden="true"></span>
            <span class="account-name">{{ account.login_id || account.name }}</span>
          </summary>
          <div class="account-menu">
            <div class="account-menu-meta">Đăng nhập lúc {{ account.logged_in_at }}</div>
            <button v-if="!isAdmin" class="account-menu-btn" disabled>Hồ sơ</button>
            <button class="account-menu-btn" :disabled="signingOut" @click="signOut">
              Đăng xuất
            </button>
          </div>
        </details>
      </header>

      <section v-if="!isAdminRoute" class="blk">
        <h3>{{ isAdmin ? 'TRANG CHỦ (ADMIN)' : 'TRANG CHỦ (USER)' }}</h3>
        <nav class="home-menu" aria-label="Chức năng thư viện">
          <div
            v-for="group in isAdmin ? adminMenuGroups : readerMenuGroups"
            :key="group.heading"
            class="home-menu-group"
          >
            <h4>{{ group.heading }}</h4>
            <div class="home-menu-list">
              <button
                v-for="item in group.items"
                :key="item.label"
                type="button"
                class="home-menu-item"
                :disabled="!item.routeName"
                @click="goSection(item)"
              >
                {{ item.label }}
              </button>
            </div>
          </div>
        </nav>
      </section>

      <template v-else-if="isAdmin && isHistoryRoute">
        <nav class="nav-tabs" aria-label="Lịch sử mượn">
          <button class="tab-btn" @click="goHome">Trang chủ</button>
          <button
            class="tab-btn"
            :class="{ active: route.name === 'history' }"
            @click="router.push({ name: 'history' })"
          >
            Lịch sử mượn
          </button>
          <button v-if="route.name === 'history-detail'" class="tab-btn active" type="button">
            Chi tiết
          </button>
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
          <button v-if="route.name === 'category-edit'" class="tab-btn active" type="button">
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
.account-dropdown {
  position: relative;
}

.account-trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  list-style: none;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ink);
}

.account-trigger::-webkit-details-marker {
  display: none;
}

.account-trigger:hover,
.account-dropdown[open] .account-trigger {
  background: var(--sky-l);
}

.account-name::after {
  content: '';
  display: inline-block;
  margin-left: 6px;
  vertical-align: middle;
  border: 4px solid transparent;
  border-top-color: currentColor;
  border-bottom: 0;
}

.avatar,
.account-trigger img {
  display: inline-block;
  vertical-align: middle;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  object-fit: cover;
}

.avatar {
  background:
    radial-gradient(circle at 50% 34%, #ffffff 5px, transparent 5.5px),
    radial-gradient(circle at 50% 96%, #ffffff 10.5px, #b8c6d4 11px);
}

.account-menu {
  position: absolute;
  right: 0;
  top: 40px;
  z-index: 30;
  min-width: 220px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-dd);
  padding: 4px 0;
}

.account-menu-meta {
  padding: 7px 14px 8px;
  font-size: 12px;
  color: var(--ink-subtle);
  border-bottom: 1px solid var(--sky-l);
  margin-bottom: 4px;
  white-space: nowrap;
}

.account-menu-btn {
  display: block;
  width: 100%;
  text-align: left;
  padding: 7px 14px;
  border: 0;
  background: transparent;
  color: var(--ink);
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}

.account-menu-btn:hover:not(:disabled) {
  background: var(--sky-l);
  color: var(--sky-d);
}

.account-menu-btn:disabled {
  color: #9db6c9;
  cursor: not-allowed;
}
</style>
