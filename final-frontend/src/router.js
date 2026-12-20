import { createRouter, createWebHashHistory } from 'vue-router'
import HistorySummary from './pages/HistorySummary.vue'
import HistoryDetail from './pages/HistoryDetail.vue'

export default createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: { render: () => null } },
    { path: '/lich-su-muon', name: 'history', component: HistorySummary },
    { path: '/lich-su-muon/chi-tiet', name: 'history-detail', component: HistoryDetail },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})
