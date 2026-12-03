/**
 * 应用路由冒烟：验证 /harvest-verify 能在真实 App 外壳与路由下挂载，
 * 侧边导航包含样方核认入口，且手机工作台关键内容渲染。
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import App from '@/App.vue'
import router from '@/router'
import { resetHarvestQuadratData } from '@/api/harvest-quadrat-service'

describe('App 路由 · 样方核认入口', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    localStorage.clear()
    resetHarvestQuadratData()
  })

  it('导航到 /harvest-verify 渲染样方核认工作台与导航项', async () => {
    router.push('/harvest-verify')
    await router.isReady()
    const wrapper = mount(App, { attachTo: document.body, global: { plugins: [router] } })
    await nextTick()
    await nextTick()

    expect(wrapper.find('[data-testid="phone-device"]').text()).toBe('PHONE-HV-01')
    expect(wrapper.find('[data-testid="quadrat-card-QF-A02-Z01"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="quadrat-card-QF-A01-M01"]').exists()).toBe(true)
    // 侧边导航含样方核认链接
    const navLinks = wrapper.findAll('a.nav-item')
    const labels = navLinks.map((a) => a.text())
    expect(labels.some((label) => label.includes('样方核认'))).toBe(true)
    const verifyLink = navLinks.find((a) => a.attributes('href') === '/harvest-verify')
    expect(verifyLink).toBeTruthy()

    wrapper.unmount()
  })

  it('/harvest 通用收割测产页展示样方核认入口横幅', async () => {
    router.push('/harvest')
    await router.isReady()
    const wrapper = mount(App, { attachTo: document.body, global: { plugins: [router] } })
    await nextTick()
    await nextTick()
    const banner = wrapper.find('[data-testid="goto-harvest-verify"]')
    expect(banner.exists()).toBe(true)
    expect(banner.attributes('href')).toBe('/harvest-verify')
    wrapper.unmount()
  })
})
