import { createRouter, createWebHashHistory } from 'vue-router'
import HistorySummary from './pages/HistorySummary.vue'
import HistoryDetail from './pages/HistoryDetail.vue'
import CategoryList from './components/CategoryList.vue'
import CategoryCreateFlow from './components/CategoryCreateFlow.vue'
import CategoryEditFlow from './components/CategoryEditFlow.vue'
import BookList from './components/BookList.vue'
import BookCreateFlow from './components/BookCreateFlow.vue'

export default createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: { render: () => null } },
    { path: '/the-loai', name: 'categories', component: CategoryList },
    { path: '/the-loai/them', name: 'category-create', component: CategoryCreateFlow },
    { path: '/the-loai/:id/sua', name: 'category-edit', component: CategoryEditFlow },
    { path: '/sach', name: 'books', component: BookList },
    { path: '/sach/them', name: 'book-create', component: BookCreateFlow },
    { path: '/lich-su-muon', name: 'history', component: HistorySummary },
    { path: '/lich-su-muon/chi-tiet', name: 'history-detail', component: HistoryDetail },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})
