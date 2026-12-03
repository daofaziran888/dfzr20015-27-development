/**
 * 样方核认域测试：
 * 完整覆盖任务剧本 —— 一笔真正零收成（水淹）与一笔缺报样方在手机上办理汇总，
 * 确认前补有效复称、确认时同机补发迟到复称，报告给出取数依据与下一次复核事项；
 * 以及零实收证据、待报原因、缺面积防护、复称来源链保留、报告关联开放复核等规则。
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { createSeedReconciliation } from '@/data/harvest-quadrat-seed'
import * as hq from '@/domain/harvest-quadrat'
import * as harvestModule from '@/domain/harvest'
import * as service from '@/api/harvest-quadrat-service'

const ZERO_Q = 'QF-A02-Z01' // 水淹真正零收成
const MISS_Q = 'QF-A01-M01' // 尚未过磅的缺报样方
const AREA_Q = 'QF-B02-A01' // 已过磅但缺面积
const NORMAL_Q = 'QF-A01-N02' // 正常有产样方
const REPORT_ID = 'RPT-HV-01'

function fresh() {
  return createSeedReconciliation()
}

describe('面积与亩产规则', () => {
  it('空值/0/负数/非数字面积都解析为缺失 null', () => {
    expect(hq.parseAreaMu('')).toBeNull()
    expect(hq.parseAreaMu(null)).toBeNull()
    expect(hq.parseAreaMu(undefined)).toBeNull()
    expect(hq.parseAreaMu('0')).toBeNull()
    expect(hq.parseAreaMu('-2')).toBeNull()
    expect(hq.parseAreaMu('abc')).toBeNull()
    expect(hq.parseAreaMu('0.10')).toBe(0.1)
    expect(hq.parseAreaMu(0.08)).toBe(0.08)
  })

  it('缺面积时亩产返回 null，绝不用零面积求亩产', () => {
    expect(hq.computeYieldPerMu(30, null)).toBeNull()
    expect(hq.computeYieldPerMu(30, 0)).toBeNull()
    expect(hq.computeYieldPerMu(30, -1)).toBeNull()
    expect(hq.computeYieldPerMu(61.58, 0.1)).toBe(615.8)
    expect(hq.computeYieldPerMu(0, 0.08)).toBe(0)
  })
})

describe('初始剧本的样方状态推导', () => {
  it('水淹样方已先登记零产但待核认，且证据齐备', () => {
    const data = fresh()
    const view = hq.buildQuadratView(hq.getQuadratCase(data, ZERO_Q)!)
    expect(view.flooded).toBe(true)
    expect(view.status).toBe('零产待核认')
    expect(view.zeroRegisteredAt).toBe('2026-11-28 09:40:00')
    expect(view.zeroEvidence.ok).toBe(true)
    expect(view.zeroEvidence.basis).toBe('两者齐备')
    expect(view.zeroEvidence.evidenceIds).toContain('W-Z01-01')
    expect(view.zeroEvidence.evidenceIds).toContain('STMT-Z01-01')
  })

  it('未上报样方没有称重单，显示待报并说明尚未过磅原因', () => {
    const data = fresh()
    const view = hq.buildQuadratView(hq.getQuadratCase(data, MISS_Q)!)
    expect(view.weighingChain).toHaveLength(0)
    expect(view.effectiveWeighing).toBeNull()
    expect(view.status).toBe('待报')
    expect(view.reason).toContain('尚未过磅')
    expect(view.reason).toContain('没有称重资料')
  })

  it('缺面积样方已过磅但亩产不可计算并给出原因', () => {
    const data = fresh()
    const view = hq.buildQuadratView(hq.getQuadratCase(data, AREA_Q)!)
    expect(view.areaMissing).toBe(true)
    expect(view.status).toBe('已过磅')
    expect(view.yieldPerMuKg).toBeNull()
    expect(view.reason).toContain('缺面积')
    expect(view.reason).toContain('零面积')
  })

  it('正常样方按重量/面积折算亩产 615.8 公斤/亩', () => {
    const data = fresh()
    const view = hq.buildQuadratView(hq.getQuadratCase(data, NORMAL_Q)!)
    expect(view.yieldPerMuKg).toBe(615.8)
  })
})

describe('零实收核认证据规则', () => {
  it('没有已确认称重或现场说明时拒绝核认零产', () => {
    const data = fresh()
    const result = hq.verifyZeroHarvest(data, MISS_Q, { verifiedBy: '张三', at: '2026-12-03 09:00:00' })
    expect(result.ok).toBe(false)
    expect(result.message).toContain('已确认的称重单')
    expect(hq.getQuadratCase(data, MISS_Q)!.zeroVerification).toBeNull()
  })

  it('未确认的现场说明不能作为零实收证据，确认后才可核认', () => {
    const data = fresh()
    const added = hq.addFieldStatement(data, MISS_Q, {
      content: '该样方积水绝收（现场说明草稿）',
      author: '李四',
      at: '2026-12-03 08:50:00',
      confirmed: false,
    })
    expect(added.ok).toBe(true)
    const before = hq.verifyZeroHarvest(data, MISS_Q, { at: '2026-12-03 09:00:00' })
    expect(before.ok).toBe(false)

    const confirmed = hq.confirmFieldStatement(data, added.value!.id, { by: '张三', at: '2026-12-03 09:05:00' })
    expect(confirmed.ok).toBe(true)
    const ok = hq.verifyZeroHarvest(data, MISS_Q, { verifiedBy: '张三', at: '2026-12-03 09:06:00' })
    expect(ok.ok).toBe(true)
    expect(ok.value!.basis).toBe('已确认现场说明')
    expect(ok.value!.evidenceIds).toContain(added.value!.id)
  })

  it('水淹零样方凭已确认零称重+现场说明核认为两者齐备', () => {
    const data = fresh()
    const result = hq.verifyZeroHarvest(data, ZERO_Q, { verifiedBy: '张三', at: '2026-12-03 09:10:00' })
    expect(result.ok).toBe(true)
    expect(result.value!.basis).toBe('两者齐备')
    const view = hq.buildQuadratView(hq.getQuadratCase(data, ZERO_Q)!)
    expect(view.status).toBe('零产已核认')
    expect(view.reason).toContain('零实收已核认')
  })
})

describe('实收缺报说明与汇总预检', () => {
  it('登记缺报说明后待报原因带上说明内容，且无说明时汇总被拦截', () => {
    const data = fresh()
    const blocked = hq.confirmSummary(data, { at: '2026-12-03 09:00:00' })
    expect(blocked.ok).toBe(false)
    expect(blocked.message).toContain(ZERO_Q) // 零产未核认
    expect(blocked.message).toContain(MISS_Q) // 缺报无说明

    const note = hq.registerMissingNote(data, MISS_Q, {
      reason: '尚未过磅',
      explanation: '样方尚未收割过磅，无称重单，需安排补磅',
      reporter: '张三',
      at: '2026-12-03 09:15:00',
    })
    expect(note.ok).toBe(true)
    expect(note.value!.reason).toBe('尚未过磅')
    const view = hq.buildQuadratView(hq.getQuadratCase(data, MISS_Q)!)
    expect(view.status).toBe('待报')
    expect(view.reason).toContain('实收缺报说明')
    expect(view.reason).toContain('安排补磅')
  })

  it('缺报说明内容为空或报告人为空时拒绝登记', () => {
    const data = fresh()
    expect(hq.registerMissingNote(data, MISS_Q, { explanation: '', reporter: '张三' }).ok).toBe(false)
    expect(hq.registerMissingNote(data, MISS_Q, { explanation: '情况', reporter: '' }).ok).toBe(false)
  })
})

describe('有效复称来源链保留', () => {
  it('没有旧称重单时不允许复称', () => {
    const data = fresh()
    const result = hq.addReweigh(data, MISS_Q, { netWeightKg: '10', at: '2026-12-03 09:20:00' })
    expect(result.ok).toBe(false)
    expect(result.message).toContain('旧称重单')
  })

  it('复称替代旧单但旧测值、旧来源与旧记录完整保留', () => {
    const data = fresh()
    const result = hq.addReweigh(data, ZERO_Q, {
      netWeightKg: '0',
      reason: '汇总前现场复称，空秤确认水淹零收',
      operator: '张三',
      at: '2026-12-03 09:20:00',
    })
    expect(result.ok).toBe(true)
    const newRecord = result.value!.record
    const oldRecord = result.value!.oldRecord

    expect(newRecord.kind).toBe('复称')
    expect(newRecord.status).toBe('有效')
    expect(newRecord.replacesId).toBe('W-Z01-01')
    // 新单上的旧测值快照
    expect(newRecord.previous).toMatchObject({
      id: 'W-Z01-01',
      netWeightKg: 0,
      kind: '初次过磅',
      source: { deviceId: 'PHONE-HV-01', operator: '李四' },
    })
    // 旧单没有被删除，只改状态并指向新单
    const kept = hq.getQuadratCase(data, ZERO_Q)!.weighings.find((w) => w.id === 'W-Z01-01')!
    expect(kept).toBe(oldRecord)
    expect(kept.status).toBe('已被替代')
    expect(kept.supersededBy).toBe(newRecord.id)
    expect(kept.netWeightKg).toBe(0)
    expect(kept.source.deviceId).toBe('PHONE-HV-01')
    // 当前有效测值是新单
    expect(hq.effectiveWeighing(hq.getQuadratCase(data, ZERO_Q)!)?.id).toBe(newRecord.id)
    // 链上两张单都在，顺序完整
    const chain = hq.weighingChain(hq.getQuadratCase(data, ZERO_Q)!)
    expect(chain.map((w) => w.id)).toEqual(['W-Z01-01', newRecord.id])
  })

  it('复称新结果必须是非负数字', () => {
    const data = fresh()
    expect(hq.addReweigh(data, ZERO_Q, { netWeightKg: 'abc' }).ok).toBe(false)
    expect(hq.addReweigh(data, ZERO_Q, { netWeightKg: '-3' }).ok).toBe(false)
  })
})

describe('完整手机办理剧本：零收成 + 缺报 → 汇总 → 迟到复称 → 报告复核', () => {
  function runScenario() {
    const data = fresh()

    // 手机上先完成两笔样方核认/缺报办理
    const zeroVerify = hq.verifyZeroHarvest(data, ZERO_Q, { verifiedBy: '张三', at: '2026-12-03 09:10:00' })
    expect(zeroVerify.ok).toBe(true)

    const missingNote = hq.registerMissingNote(data, MISS_Q, {
      reason: '尚未过磅',
      explanation: 'QF-A01-M01 样方今日尚未收割过磅，现场无称重单，报告人员先按缺报说明办理汇总，随后安排补磅',
      reporter: '张三',
      at: '2026-12-03 09:15:00',
      accepted: true,
      acceptedBy: '李四',
    })
    expect(missingNote.ok).toBe(true)

    // 确认汇总前补一份有效复称（针对零收样方，旧零称重 → 复称）
    const preReweigh = hq.addReweigh(data, ZERO_Q, {
      netWeightKg: 0,
      reason: '确认汇总前现场复称：容器空秤，确认水淹样方零收',
      operator: '张三',
      at: '2026-12-03 09:20:00',
    })
    expect(preReweigh.ok).toBe(true)
    const preRecordId = preReweigh.value!.record.id

    // 确认汇总：同一手机补发一笔迟到的有效复称
    const confirmed = hq.confirmSummary(data, { at: '2026-12-03 09:30:00', confirmedBy: '张三' })
    expect(confirmed.ok).toBe(true)
    const summary = confirmed.value!.summary
    expect(summary.status).toBe('已确认')
    expect(confirmed.value!.deliveries).toHaveLength(1)
    const lateDelivery = confirmed.value!.deliveries[0]
    expect(lateDelivery.ticketId).toBe('LATE-REW-001')
    expect(lateDelivery.deviceId).toBe('PHONE-HV-01')
    const lateRecordId = lateDelivery.recordId

    const zCase = hq.getQuadratCase(data, ZERO_Q)!
    const lateRecord = zCase.weighings.find((w) => w.id === lateRecordId)!
    expect(lateRecord.kind).toBe('迟到复称')
    expect(lateRecord.status).toBe('有效')
    expect(lateRecord.source.channel).toBe('同机补发')
    expect(lateRecord.source.deviceId).toBe('PHONE-HV-01')
    expect(lateRecord.replacesId).toBe(preRecordId)
    expect(lateRecord.previous?.id).toBe(preRecordId)
    // 三段来源链全部保留：初磅 → 确认前复称 → 迟到复称
    expect(hq.weighingChain(zCase).map((w) => w.id)).toEqual(['W-Z01-01', preRecordId, lateRecordId])
    expect(zCase.weighings.find((w) => w.id === 'W-Z01-01')?.status).toBe('已被替代')
    expect(zCase.weighings.find((w) => w.id === preRecordId)?.status).toBe('已被替代')

    // 迟到称重归属核对：工单/复称单/样方/手机一致
    const attribution = hq.checkLateAttribution(data)
    expect(attribution).toHaveLength(1)
    expect(attribution[0].ok).toBe(true)
    expect(attribution[0].belongsToSamePhone).toBe(true)
    expect(attribution[0].code).toBe(ZERO_Q)
    expect(attribution[0].message).toContain('PHONE-HV-01')

    // 汇总行规则
    const zLine = summary.lines.find((l) => l.quadratId === ZERO_Q)!
    expect(zLine.zeroConfirmed).toBe(true)
    expect(zLine.included).toBe(true)
    expect(zLine.netWeightKg).toBe(0)
    expect(zLine.yieldPerMuKg).toBe(0) // 面积 0.08 有效，零产 → 0 亩产
    expect(zLine.effectiveWeighingId).toBe(lateRecordId)
    expect(zLine.chainIds).toEqual(['W-Z01-01', preRecordId, lateRecordId])

    const mLine = summary.lines.find((l) => l.quadratId === MISS_Q)!
    expect(mLine.included).toBe(false)
    expect(mLine.netWeightKg).toBeNull()
    expect(mLine.yieldPerMuKg).toBeNull()
    expect(mLine.exclusionReason).toContain('待报')
    expect(mLine.exclusionReason).toContain(missingNote.value!.id)

    const areaLine = summary.lines.find((l) => l.quadratId === AREA_Q)!
    expect(areaLine.included).toBe(true)
    expect(areaLine.netWeightKg).toBe(30)
    expect(areaLine.yieldPerMuKg).toBeNull()
    expect(areaLine.exclusionReason).toContain('缺面积')

    const normalLine = summary.lines.find((l) => l.quadratId === NORMAL_Q)!
    expect(normalLine.yieldPerMuKg).toBe(615.8)

    // 合计：0(零) + 30(缺面积但计重量) + 61.58(正常) = 91.58
    expect(summary.totalHarvestKg).toBe(91.58)
    // 参与亩产加权的面积：0.08(零) + 0.10(正常) = 0.18；缺面积样方不进分母
    expect(summary.totalMeasuredAreaMu).toBe(0.18)
    expect(summary.weightedYieldPerMuKg).toBe(342.1) // 61.58 / 0.18

    // 待报挂账包含缺报说明
    expect(summary.pendingNotes.map((n) => n.noteId)).toContain(missingNote.value!.id)
    expect(summary.zeroQuadratIds).toEqual([ZERO_Q])

    // 总结报告关联实收缺报说明 → 生成并决定开放复核
    const linked = hq.linkMissingNotes(data, REPORT_ID, [missingNote.value!.id], { at: '2026-12-03 09:35:00' })
    expect(linked.ok).toBe(true)
    const review = linked.value!.reviews[0]
    expect(review.kind).toBe('补磅复核')
    expect(review.quadratId).toBe(MISS_Q)
    const opened = hq.openReview(data, review.id, { by: '张三', at: '2026-12-03 09:40:00' })
    expect(opened.ok).toBe(true)
    expect(data.reports[0].openedReviewId).toBe(review.id)

    // 报告结论：取数依据 / 零核对 / 迟到归属 / 缺报办理 / 下次复核
    const packet = hq.buildReportPacket(data, REPORT_ID)!
    expect(packet).not.toBeNull()
    const basisIds = packet.dataBasis.map((ref) => ref.id)
    expect(basisIds).toContain('W-Z01-01')
    expect(basisIds).toContain(preRecordId)
    expect(basisIds).toContain(lateRecordId)
    expect(basisIds).toContain(missingNote.value!.id)
    expect(basisIds).toContain(summary.id)

    const zeroCheck = packet.zeroChecks.find((z) => z.quadratId === ZERO_Q)!
    expect(zeroCheck.verified).toBe(true)
    expect(zeroCheck.basis).toBe('两者齐备')

    expect(packet.lateAttribution[0].ok).toBe(true)
    const handling = packet.missingHandling[0]
    expect(handling.noteId).toBe(missingNote.value!.id)
    expect(handling.reviewId).toBe(review.id)
    expect(handling.reviewStatus).toBe('已开放')

    const nextActions = packet.nextReviewItems.map((item) => item.action).join('\n')
    expect(nextActions).toContain(MISS_Q) // 补磅复核事项
    expect(nextActions).toContain(AREA_Q) // 面积补录事项
    expect(packet.narrative.join('\n')).toContain('下一次复核事项')
    expect(packet.narrative.join('\n')).toContain(lateRecordId)
    expect(packet.narrative.join('\n')).toContain('取数依据')

    return { data, summary, lateRecordId, preRecordId, missingNoteId: missingNote.value!.id, reviewId: review.id }
  }

  it('端到端：零收成与缺报办理汇总，确认前后复称与迟到补发，报告可指取数依据与下次复核', () => {
    const scenario = runScenario()

    // 确认之后再补一笔有效复称：报告的下一次复核事项应提示汇总后新复称需重新取数
    const after = hq.addReweigh(scenario.data, ZERO_Q, {
      netWeightKg: 0,
      reason: '汇总确认后再次复核，结果仍为零收',
      operator: '张三',
      at: '2026-12-03 10:05:00',
    })
    expect(after.ok).toBe(true)
    const packet2 = hq.buildReportPacket(scenario.data, REPORT_ID)!
    const postItems = packet2.nextReviewItems.filter((item) => item.kind === '汇总后复称')
    expect(postItems).toHaveLength(1)
    expect(postItems[0].action).toContain(scenario.summary.id)
    expect(postItems[0].action).toContain(after.value!.record.id)

    // 旧的迟到复称仍在链上且被替代但未消失
    const chain = hq.weighingChain(hq.getQuadratCase(scenario.data, ZERO_Q)!)
    expect(chain).toHaveLength(4)
    expect(chain.find((w) => w.id === scenario.lateRecordId)?.status).toBe('已被替代')
    expect(chain.find((w) => w.id === 'W-Z01-01')).toBeTruthy()

    // 办结复核后报告结论反映已办结
    const done = hq.completeReview(scenario.data, scenario.reviewId, {
      resolution: '已安排 QF-A01-M01 补磅，称重单回填后重新汇总',
      by: '张三',
      at: '2026-12-03 11:00:00',
    })
    expect(done.ok).toBe(true)
    const packet3 = hq.buildReportPacket(scenario.data, REPORT_ID)!
    const handling = packet3.missingHandling[0]
    expect(handling.reviewStatus).toBe('已办结')
  })
})

describe('迟到复称跨机归属异常', () => {
  it('非同一手机补发的迟到复称归属核对不通过', () => {
    const data = fresh()
    // 先把工单改成另一台手机
    data.lateTickets[0].deviceId = 'PHONE-OTHER-9'
    const delivered = hq.deliverLateReweighs(data, { deviceId: 'PHONE-OTHER-9', at: '2026-12-03 09:30:00' })
    expect(delivered.ok).toBe(true)
    const checks = hq.checkLateAttribution(data)
    expect(checks[0].ok).toBe(false)
    expect(checks[0].belongsToSamePhone).toBe(false)
    expect(checks[0].message).toContain('不一致')
  })

  it('确认汇总只补发本机工单', () => {
    const data = fresh()
    hq.verifyZeroHarvest(data, ZERO_Q, { at: '2026-12-03 09:10:00' })
    hq.registerMissingNote(data, MISS_Q, { reason: '尚未过磅', explanation: '待补磅', reporter: '张三', at: '2026-12-03 09:15:00' })
    data.lateTickets[0].deviceId = 'PHONE-OTHER-9'
    const result = hq.confirmSummary(data, { at: '2026-12-03 09:30:00' })
    expect(result.ok).toBe(true)
    expect(result.value!.deliveries).toHaveLength(0)
    expect(data.lateTickets[0].status).toBe('待补发')
  })
})

describe('报告关联按缺报原因决定复核类型', () => {
  it('面积缺失说明生成面积核实复核，水淹说明生成零实收复核', () => {
    const data = fresh()
    const areaNote = hq.registerMissingNote(data, AREA_Q, {
      reason: '面积缺失',
      explanation: '样方面积未测量回填',
      reporter: '王五',
      at: '2026-12-03 08:00:00',
    })
    const floodNote = hq.registerMissingNote(data, ZERO_Q, {
      reason: '水淹绝收',
      explanation: '水淹绝收已核认，报告留档',
      reporter: '李四',
      at: '2026-12-03 08:10:00',
    })
    const linked = hq.linkMissingNotes(data, REPORT_ID, [areaNote.value!.id, floodNote.value!.id])
    expect(linked.ok).toBe(true)
    const kinds = linked.value!.reviews.map((r) => r.kind)
    expect(kinds).toContain('面积核实复核')
    expect(kinds).toContain('零实收复核')
  })

  it('重复关联同一说明不重复生成复核', () => {
    const data = fresh()
    const note = hq.registerMissingNote(data, MISS_Q, { reason: '未上报', explanation: '未上报', reporter: '张三' })
    const first = hq.linkMissingNotes(data, REPORT_ID, [note.value!.id])
    const second = hq.linkMissingNotes(data, REPORT_ID, [note.value!.id])
    expect(first.value!.reviews).toHaveLength(1)
    expect(second.value!.reviews).toHaveLength(0)
    expect(data.reports[0].linkedNoteIds).toHaveLength(1)
  })
})

describe('本地服务持久化', () => {
  beforeEach(() => {
    service.resetHarvestQuadratData()
  })

  it('重置后是种子剧本，动作落盘并可重新读取', () => {
    const initial = service.loadHarvestQuadratData()
    expect(initial.quadrats).toHaveLength(4)
    expect(initial.lateTickets[0].status).toBe('待补发')

    const outcome = service.addMissingNote(MISS_Q, {
      reason: '尚未过磅',
      explanation: '服务层登记的缺报说明',
      reporter: '张三',
    })
    expect(outcome.ok).toBe(true)
    const reloaded = service.loadHarvestQuadratData()
    const miss = hq.getQuadratCase(reloaded, MISS_Q)!
    expect(miss.missingNotes).toHaveLength(1)
    expect(miss.missingNotes[0].explanation).toContain('服务层')

    const packet = service.getReportPacket(REPORT_ID)
    expect(packet).not.toBeNull()

    service.resetHarvestQuadratData()
    expect(service.loadHarvestQuadratData().quadrats.find((q) => q.info.id === MISS_Q)!.missingNotes).toHaveLength(0)
  })

  it('服务层完整汇总动作返回最新快照', () => {
    service.verifyZero(ZERO_Q, { verifiedBy: '张三' })
    service.addMissingNote(MISS_Q, { reason: '尚未过磅', explanation: '待补磅', reporter: '张三' })
    const outcome = service.confirmSummary({ at: '2026-12-03 09:30:00' })
    expect(outcome.ok).toBe(true)
    expect(outcome.value?.summary.lateDeliveries).toHaveLength(1)
    const views = service.getQuadratViews()
    expect(views.find((v) => v.quadratId === ZERO_Q)!.status).toBe('零产已核认')
  })
})

describe('从既有 harvest 域入口复用样方核认能力', () => {
  it('harvest 模块再导出的规则与别名可用，且原 validate/analyzeYield 不受影响', () => {
    expect(typeof harvestModule.verifyZeroHarvest).toBe('function')
    expect(typeof harvestModule.registerMissingNote).toBe('function')
    expect(typeof harvestModule.addReweigh).toBe('function')
    expect(typeof harvestModule.confirmSummary).toBe('function')
    expect(typeof harvestModule.linkMissingNotes).toBe('function')
    expect(typeof harvestModule.buildReportPacket).toBe('function')
    expect(typeof harvestModule.computeYieldPerMu).toBe('function')
    // 既有收割测产校验/分析保持原行为
    expect(harvestModule.validate({ '地块编号': 'P1', '理论亩产': '500', '实际亩产': '400' })).toEqual([])
    expect(harvestModule.analyzeYield({ '理论亩产': '500', '实际亩产': '400' }).status).toBe('欠产')

    const data = createSeedReconciliation()
    const zero = harvestModule.verifyZero(
      data,
      ZERO_Q,
      { verifiedBy: '张三', at: '2026-12-03 09:10:00' },
    )
    expect(zero.ok).toBe(true)
    const note = harvestModule.reportMissing(data, MISS_Q, {
      reason: '尚未过磅',
      explanation: '经 harvest 入口登记的缺报说明',
      reporter: '张三',
    })
    expect(note.ok).toBe(true)
    const summary = harvestModule.confirmYieldSummary(data, { at: '2026-12-03 09:30:00' })
    expect(summary.ok).toBe(true)
    expect(summary.value?.summary.lateDeliveries).toHaveLength(1)
  })
})
