import { createRouter, createWebHistory } from 'vue-router'

import Overview from '@/views/Overview.vue'
import WorkbenchView from '@/views/WorkbenchView.vue'
import HarvestQuadratView from '@/views/HarvestQuadratView.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'overview', component: Overview },
    // 收割测产 · 手机样方核认工作台（零实收核认 / 缺报待报 / 复称来源链 / 汇总补发 / 报告复核）
    { path: '/harvest-verify', name: 'harvest-quadrat', component: HarvestQuadratView },
    { path: '/:moduleKey', name: 'module', component: WorkbenchView, props: true },
  ],
})

export default router
