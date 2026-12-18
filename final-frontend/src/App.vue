<script setup>
import { onMounted, ref } from 'vue'
import CategoryList from './components/CategoryList.vue'
import CategoryCreateFlow from './components/CategoryCreateFlow.vue'
import { getSession, logoutDemo, switchDemoRole } from './api/categories'

const activeTab = ref('list') // 'list' | 'create'
const currentUser = ref(null)
const reloadTrigger = ref(0)
const authBusy = ref(false)

async function refreshSession() {
  try {
    const data = await getSession()
    currentUser.value = data.user || null
  } catch {
    currentUser.value = null
  }
}

async function handleSwitchRole(role) {
  authBusy.value = true
  try {
    const data = await switchDemoRole(role)
    currentUser.value = data.user || null
    reloadTrigger.value += 1
  } finally {
    authBusy.value = false
  }
}

async function handleLogout() {
  authBusy.value = true
  try {
    await logoutDemo()
    currentUser.value = null
    reloadTrigger.value += 1
  } finally {
    authBusy.value = false
  }
}

function handleCreated() {
  reloadTrigger.value += 1
}

function goBackToList() {
  activeTab.value = 'list'
  reloadTrigger.value += 1
}

onMounted(async () => {
  await refreshSession()
  if (!currentUser.value) {
    await handleSwitchRole('admin')
  }
})
</script>

<template>
  <main class="layout">
    <header class="topbar">
      <div>
        <h1>Quản lý Thể loại sách</h1>
        <p class="topbar-subtitle">Phân hệ B · No2–No3 (Tìm kiếm, phân trang &amp; thêm thể loại)</p>
      </div>

      <div class="role-bar">
        <span
          class="role-badge"
          :class="{
            user: currentUser?.role === 'user',
            guest: !currentUser,
          }"
        >
          {{
            currentUser
              ? `${currentUser.name} (${currentUser.role === 'admin' ? 'Thủ thư' : 'Bạn đọc'})`
              : 'Chưa đăng nhập'
          }}
        </span>
        <button
          type="button"
          class="btn btn-sm"
          :disabled="authBusy"
          @click="handleSwitchRole('admin')"
        >
          Phiên Thủ thư
        </button>
        <button
          type="button"
          class="btn btn-sm"
          :disabled="authBusy"
          @click="handleSwitchRole('user')"
        >
          Phiên Bạn đọc
        </button>
        <button
          type="button"
          class="btn btn-sm"
          :disabled="authBusy"
          @click="handleLogout"
        >
          Đăng xuất
        </button>
      </div>
    </header>

    <nav class="nav-tabs" aria-label="Chức năng thể loại">
      <button
        type="button"
        class="tab-btn"
        :class="{ active: activeTab === 'list' }"
        @click="activeTab = 'list'"
      >
        Danh sách thể loại (No2)
      </button>
      <button
        type="button"
        class="tab-btn"
        :class="{ active: activeTab === 'create' }"
        @click="activeTab = 'create'"
      >
        Thêm thể loại mới (No3)
      </button>
    </nav>

    <CategoryList
      v-if="activeTab === 'list'"
      :reload-trigger="reloadTrigger"
      @go-create="activeTab = 'create'"
    />
    <CategoryCreateFlow
      v-else
      @created="handleCreated"
      @back-to-list="goBackToList"
    />
  </main>
</template>
