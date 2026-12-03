/**
 * 样方核认手机工作台的组件级剧本测试（happy-dom + @vue/test-utils）：
 * 直接点击真实渲染的 Vue 视图，走完「核认零收成 → 登记缺报 → 确认汇总
 * （同机补发迟到复称）→ 报告关联缺报说明 → 开放复核 → 查看取数依据与下次复核」。
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import HarvestQuadratView from '@/views/HarvestQuadratView.vue'
import { resetHarvestQuadratData } from '@/api/harvest-quadrat-service'

function frontendRoot(): string {
  const candidates = [process.cwd(), resolve(process.cwd(), 'frontend'), '/workspace/frontend']
  return candidates.find((dir) => existsSync(resolve(dir, 'public/desk/index.html'))) ?? process.cwd()
}

function mountView() {
  resetHarvestQuadratData()
  return mount(HarvestQuadratView, { attachTo: document.body })
}

describe('HarvestQuadratView 手机端完整剧本', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    localStorage.clear()
  })

  it('在手机工作台完成零收成核认、缺报登记、汇总补发迟到复称与报告复核', async () => {
    const wrapper = mountView()
    await nextTick()

    // 本机手机与两个主角样方都在页面上
    expect(wrapper.find('[data-testid="phone-device"]').text()).toBe('PHONE-HV-01')
    expect(wrapper.find('[data-testid="quadrat-card-QF-A02-Z01"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="quadrat-card-QF-A01-M01"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="quadrat-status-QF-A02-Z01"]').text()).toBe('零产待核认')
    expect(wrapper.find('[data-testid="quadrat-status-QF-A01-M01"]').text()).toBe('待报')
    // 缺面积样方有明确警示
    expect(wrapper.find('[data-testid="quadrat-area-QF-B02-A01"]').text()).toContain('缺失')

    // 1) 核认水淹零收成：证据已在种子中齐备，直接依据现有证据核认
    await wrapper.find('[data-testid="verify-zero-QF-A02-Z01"]').trigger('click')
    expect(wrapper.find('[data-testid="hq-modal-zero"]').exists()).toBe(true)
    const evidenceBtn = wrapper.find('[data-testid="submit-zero-evidence"]')
    expect((evidenceBtn.element as HTMLButtonElement).disabled).toBe(false)
    await evidenceBtn.trigger('click')
    await nextTick()
    expect(wrapper.find('[data-testid="action-message"]').text()).toContain('已核认零实收')
    expect(wrapper.find('[data-testid="quadrat-status-QF-A02-Z01"]').text()).toBe('零产已核认')

    // 1b) 确认汇总前在手机上补一笔有效复称（旧零称重保留、新单留存旧值快照）
    await wrapper.find('[data-testid="reweigh-QF-A02-Z01"]').trigger('click')
    expect(wrapper.find('[data-testid="hq-modal-reweigh"]').exists()).toBe(true)
    await wrapper.find('[data-testid="reweigh-reason"]').setValue('汇总前现场复称，空秤确认水淹样方零收')
    await wrapper.find('[data-testid="submit-reweigh"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-testid="action-message"]').text()).toContain('有效复称')
    expect(wrapper.find('[data-testid="weighing-W-Z01-01"]').classes()).toContain('is-superseded')
    expect(wrapper.find('[data-testid="weighing-chain-QF-A02-Z01"]').text()).toContain('旧测值快照')

    // 2) 为缺报样方登记实收缺报说明
    await wrapper.find('[data-testid="note-QF-A01-M01"]').trigger('click')
    expect(wrapper.find('[data-testid="hq-modal-note"]').exists()).toBe(true)
    await wrapper.find('[data-testid="note-explanation"]').setValue(
      'QF-A01-M01 尚未收割过磅，现场无称重单，先登记缺报，安排补磅',
    )
    await wrapper.find('[data-testid="submit-note"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-testid="action-message"]').text()).toContain('实收缺报说明')
    expect(wrapper.find('[data-testid="quadrat-status-QF-A01-M01"]').text()).toBe('待报')

    // 3) 确认汇总：预检通过，确认按钮可用
    await wrapper.find('[data-testid="open-confirm-summary"]').trigger('click')
    expect(wrapper.find('[data-testid="hq-modal-confirm"]').exists()).toBe(true)
    const confirmBtn = wrapper.find('[data-testid="submit-confirm-summary"]')
    expect((confirmBtn.element as HTMLButtonElement).disabled).toBe(false)
    expect(wrapper.find('[data-testid="confirm-late-preview"]').text()).toContain('LATE-REW-001')
    await confirmBtn.trigger('click')
    await nextTick()

    // 汇总结果与同机迟到补发
    expect(wrapper.find('[data-testid="latest-summary"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="summary-id"]').text()).toMatch(/^SUM-/)
    const lateBox = wrapper.find('[data-testid="late-deliveries"]').text()
    expect(lateBox).toContain('LATE-REW-001')
    expect(lateBox).toContain('PHONE-HV-01')
    expect(lateBox).toContain('QF-A02-Z01')
    // 确认时补发的迟到复称进入同一条来源链，三段记录与旧值快照都在
    const zChain = wrapper.find('[data-testid="weighing-chain-QF-A02-Z01"]').text()
    expect(zChain).toContain('迟到复称')
    expect(zChain).toContain('同机迟到补发')
    expect(zChain).toContain('旧测值快照')
    // 零样方汇总行亩产为 0，缺报样方不计算亩产，缺面积样方留空
    const zRow = wrapper.find('[data-testid="summary-line-QF-A02-Z01"]').text()
    expect(zRow).toContain('零产已核认')
    const mRow = wrapper.find('[data-testid="summary-line-QF-A01-M01"]').text()
    expect(mRow).toContain('待报挂账')
    expect(mRow).toContain('待报')
    const aRow = wrapper.find('[data-testid="summary-line-QF-B02-A01"]').text()
    expect(aRow).toContain('不计算（缺面积）')

    // 4) 总结报告勾选缺报说明 → 关联生成复核 → 开放那笔复核
    const noteCheckboxes = wrapper.findAll('[data-testid^="pick-note-"]')
    expect(noteCheckboxes.length).toBe(1)
    await noteCheckboxes[0].setValue(true)
    await wrapper.find('[data-testid="link-notes"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-testid="linked-count"]').text()).toBe('1')
    const openReviewBtn = wrapper.find('[data-testid^="open-review-"]')
    expect(openReviewBtn.exists()).toBe(true)
    await openReviewBtn.trigger('click')
    await nextTick()
    expect(wrapper.find('[data-testid="report-opened-review"]').text()).not.toBe('尚未决定')

    // 5) 生成报告结论：取数依据、零核对、迟到归属、下次复核
    await wrapper.find('[data-testid="build-packet"]').trigger('click')
    expect(wrapper.find('[data-testid="hq-modal-packet"]').exists()).toBe(true)
    const narrative = wrapper.find('[data-testid="packet-narrative"]').text()
    expect(narrative).toContain('下一次复核事项')
    expect(narrative).toContain('PHONE-HV-01')
    expect(wrapper.find('[data-testid="packet-basis"]').text()).toContain('W-Z01-01')
    expect(wrapper.find('[data-testid="packet-zero-checks"]').text()).toContain('两者齐备')
    expect(wrapper.find('[data-testid="packet-attribution"]').text()).toContain('一致')
    const nextItems = wrapper.find('[data-testid="packet-next"]').text()
    expect(nextItems).toContain('QF-A01-M01')
    expect(nextItems).toContain('QF-B02-A01')

    wrapper.unmount()
  })

  it('零产证据不足时核认按钮禁用并给出原因', async () => {
    const wrapper = mountView()
    await nextTick()
    // 缺报样方没有任何零证据，打开核认弹窗后「依据现有证据核认」应禁用
    await wrapper.find('[data-testid="verify-zero-QF-A01-M01"]').trigger('click')
    await nextTick()
    const btn = wrapper.find('[data-testid="submit-zero-evidence"]')
    expect((btn.element as HTMLButtonElement).disabled).toBe(true)
    expect(wrapper.find('[data-testid="hq-modal-zero"]').text()).toContain('已确认的称重单')
    wrapper.unmount()
  })

  it('手机 PWA 入口页提供样方核认链接并升级离线缓存版本', () => {
    const root = frontendRoot()
    const deskHtml = readFileSync(resolve(root, 'public/desk/index.html'), 'utf8')
    expect(deskHtml).toContain('href="/harvest-verify"')
    const swJs = readFileSync(resolve(root, 'public/desk/sw.js'), 'utf8')
    expect(swJs).toContain('hq-quadrat-20261203')
  })
})
