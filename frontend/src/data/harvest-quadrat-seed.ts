/**
 * 样方核认演示种子数据。
 *
 * 剧本（与验收场景一一对应）：
 * 1. QF-A02-Z01：A02 低洼水淹样方，2026-11-28 暴雨淹水先登记零产；
 *    已有一张已确认的零称重单 W-Z01-01（净重 0）和一份已确认水淹现场说明，
 *    但「零实收核认」尚未在手机上办理 —— 用于演示一笔真正零收成的核认。
 * 2. QF-A01-M01：A01 东北部样方，尚未过磅、没有任何称重单（未上报无称重单），
 *    关联既有收割草稿 HARV-0005（实际亩产为空）—— 用于演示一笔缺报与待报。
 * 3. QF-B02-A01：B02 玉米样方已过磅 30 公斤但样方面积缺失 —— 演示
 *    「缺面积不能用零面积求亩产」。
 * 4. QF-A01-N02：A01 正常水稻样方，61.58 公斤 / 0.10 亩 = 615.8 公斤/亩，
 *    与既有 HARV-0003 相互印证，让汇总有正产取数。
 * 5. 一张归属本机 PHONE-HV-01 的迟到复称工单 LATE-REW-001，
 *    在「确认汇总」时由同一手机的测产详情页补发。
 * 6. 一份关联既有总结报告 REPO-0004（2026年水稻季总结）的报告链接，
 *    用于关联实收缺报说明后决定开放哪笔复核。
 */
import type { ReconciliationData } from '@/domain/harvest-quadrat'

export const DEFAULT_PHONE = {
  deviceId: 'PHONE-HV-01',
  label: '测产核认手机·01',
  operator: '张三',
} as const

export function createSeedReconciliation(): ReconciliationData {
  return {
    version: 1,
    period: '2026年秋收测产汇总',
    phone: { ...DEFAULT_PHONE },
    seq: 200,
    quadrats: [
      {
        info: {
          id: 'QF-A02-Z01',
          code: 'QF-A02-Z01',
          plotCode: 'PLOT-A02',
          name: 'A02低洼水淹样方',
          crop: '水稻-南粳46',
          areaMu: 0.08,
          areaNote: '样方面积 0.08 亩（GPS 圈测）',
          flooded: true,
          zeroRegisteredAt: '2026-11-28 09:40:00',
          linkedHarvestCode: 'HARV-0004',
        },
        weighings: [
          {
            id: 'W-Z01-01',
            quadratId: 'QF-A02-Z01',
            seq: 1,
            kind: '初次过磅',
            netWeightKg: 0,
            grossWeightKg: 12.6,
            tareKg: 12.6,
            scaleId: 'SCALE-02',
            weighedAt: '2026-12-01 10:15:00',
            confirmed: true,
            status: '有效',
            source: {
              channel: '现场过磅',
              deviceId: 'PHONE-HV-01',
              operator: '李四',
              at: '2026-12-01 10:15:00',
              note: '水淹样方无实收稻谷，容器除皮后空秤净重 0',
            },
            replacesId: null,
            supersededBy: null,
            reason: '水淹绝收初磅',
            previous: null,
          },
        ],
        statements: [
          {
            id: 'STMT-Z01-01',
            quadratId: 'QF-A02-Z01',
            claim: '实收为零',
            content:
              '2026-11-28 凌晨暴雨，A02 低洼地排水口（MARK-0002）不畅，该样方积水超过穗高，稻株全部淹没倒伏；12-01 现场巡查取样，样方内无收获稻谷，确认绝收。',
            author: '李四',
            at: '2026-12-01 10:05:00',
            confirmed: true,
            confirmedBy: '张三',
            confirmedAt: '2026-12-01 10:20:00',
            cause: '水淹绝收',
          },
        ],
        missingNotes: [],
        zeroVerification: null,
      },
      {
        info: {
          id: 'QF-A01-M01',
          code: 'QF-A01-M01',
          plotCode: 'PLOT-A01',
          name: 'A01东北部未过磅样方',
          crop: '水稻-南粳46',
          areaMu: 0.1,
          areaNote: '样方面积 0.10 亩（取样框）',
          flooded: false,
          linkedHarvestCode: 'HARV-0005',
        },
        weighings: [],
        statements: [],
        missingNotes: [],
        zeroVerification: null,
      },
      {
        info: {
          id: 'QF-B02-A01',
          code: 'QF-B02-A01',
          plotCode: 'PLOT-B02',
          name: 'B02玉米缺面积样方',
          crop: '玉米-郑单958',
          areaMu: null,
          areaNote: '样方面积尚未回填，地块档案仅有全地块 10.3 亩，不能当作样方面积',
          flooded: false,
          linkedHarvestCode: 'HARV-0002',
        },
        weighings: [
          {
            id: 'W-B02-01',
            quadratId: 'QF-B02-A01',
            seq: 1,
            kind: '初次过磅',
            netWeightKg: 30,
            scaleId: 'SCALE-03',
            weighedAt: '2026-10-02 11:00:00',
            confirmed: true,
            status: '有效',
            source: {
              channel: '现场过磅',
              deviceId: 'PHONE-HV-01',
              operator: '王五',
              at: '2026-10-02 11:00:00',
              note: '玉米果穗脱粒后净重',
            },
            replacesId: null,
            supersededBy: null,
            reason: '初次过磅',
            previous: null,
          },
        ],
        statements: [],
        missingNotes: [],
        zeroVerification: null,
      },
      {
        info: {
          id: 'QF-A01-N02',
          code: 'QF-A01-N02',
          plotCode: 'PLOT-A01',
          name: 'A01中心正常测产样方',
          crop: '水稻-南粳46',
          areaMu: 0.1,
          areaNote: '样方面积 0.10 亩（取样框）',
          flooded: false,
          linkedHarvestCode: 'HARV-0003',
        },
        weighings: [
          {
            id: 'W-A01-02',
            quadratId: 'QF-A01-N02',
            seq: 1,
            kind: '初次过磅',
            netWeightKg: 61.58,
            scaleId: 'SCALE-01',
            weighedAt: '2025-10-05 15:30:00',
            confirmed: true,
            status: '有效',
            source: {
              channel: '现场过磅',
              deviceId: 'PHONE-HV-01',
              operator: '张三',
              at: '2025-10-05 15:30:00',
              note: '水稻实割实测，折算 615.8 公斤/亩，与 HARV-0003 一致',
            },
            replacesId: null,
            supersededBy: null,
            reason: '初次过磅',
            previous: null,
          },
        ],
        statements: [],
        missingNotes: [],
        zeroVerification: null,
      },
    ],
    reports: [
      {
        id: 'RPT-HV-01',
        code: 'REPO-0004',
        title: '2026年水稻季总结',
        period: '2026年水稻季',
        status: '草稿',
        sourceModule: 'report',
        sourceRowId: 4,
        linkedNoteIds: [],
        openedReviewId: null,
        summaryId: null,
        createdAt: '2026-12-01 16:00:00',
      },
    ],
    reviews: [],
    lateTickets: [
      {
        id: 'LATE-REW-001',
        quadratId: 'QF-A02-Z01',
        deviceId: DEFAULT_PHONE.deviceId,
        netWeightKg: 0,
        reason: '12-02 现场复称单当时离线未同步，确认汇总时由同一手机测产详情页补发为迟到有效复称',
        operator: '张三',
        weighedAt: '2026-12-02 16:20:00',
        deliverAt: 'summary-confirm',
        status: '待补发',
        deliveredRecordId: null,
      },
    ],
    summaries: [],
    events: [
      {
        id: 'EVT-201',
        at: '2026-11-28 09:40:00',
        type: '零产登记',
        message: '样方 QF-A02-Z01 被水淹，按规则先登记零产（零产待核认）',
        deviceId: DEFAULT_PHONE.deviceId,
        actor: '张三',
        quadratId: 'QF-A02-Z01',
      },
      {
        id: 'EVT-202',
        at: '2026-12-01 10:05:00',
        type: '现场说明',
        message: '样方 QF-A02-Z01 登记水淹绝收现场说明 STMT-Z01-01',
        deviceId: DEFAULT_PHONE.deviceId,
        actor: '李四',
        quadratId: 'QF-A02-Z01',
      },
      {
        id: 'EVT-203',
        at: '2026-12-01 10:15:00',
        type: '称重开单',
        message: '样方 QF-A02-Z01 开具已确认零称重单 W-Z01-01：净重 0 公斤',
        deviceId: DEFAULT_PHONE.deviceId,
        actor: '李四',
        quadratId: 'QF-A02-Z01',
      },
      {
        id: 'EVT-204',
        at: '2026-12-01 10:20:00',
        type: '现场说明确认',
        message: '现场说明 STMT-Z01-01 经报告人员张三确认，可作为零实收依据',
        deviceId: DEFAULT_PHONE.deviceId,
        actor: '张三',
        quadratId: 'QF-A02-Z01',
      },
      {
        id: 'EVT-205',
        at: '2026-12-02 16:20:00',
        type: '迟到复称工单',
        message: '本机 PHONE-HV-01 生成迟到复称工单 LATE-REW-001，待确认汇总时补发',
        deviceId: DEFAULT_PHONE.deviceId,
        actor: '张三',
        quadratId: 'QF-A02-Z01',
      },
      {
        id: 'EVT-206',
        at: '2026-12-01 16:00:00',
        type: '报告关联',
        message: '总结报告 REPO-0004《2026年水稻季总结》接入样方核认工作台',
        deviceId: DEFAULT_PHONE.deviceId,
        actor: '张三',
      },
    ],
  }
}
