/**
 * 样方核认本地数据服务。
 *
 * 与既有 `local-service.ts` 一样把数据持久化在浏览器 localStorage，
 * 但样方核认拥有独立的聚合根与存储键，避免污染通用模块的 entries 结构。
 * 所有写操作都走 `domain/harvest-quadrat.ts` 的纯规则，服务只负责
 * 读取缓存、执行动作、落盘与返回可渲染的快照。
 */
import { listRows } from '@/data/local-store'
import { createSeedReconciliation } from '@/data/harvest-quadrat-seed'
import * as hq from '@/domain/harvest-quadrat'
import type { EntryRow } from '@/data/types'
import type {
  AddReweighInput,
  AddStatementInput,
  ConfirmSummaryInput,
  FieldStatement,
  HarvestReportLink,
  LinkNotesResult,
  MissingReportNote,
  ReconciliationData,
  ReviewCase,
  RegisterMissingNoteInput,
  RegisterWeighingInput,
  ReportPacket,
  WeighingRecord,
  ZeroVerification,
} from '@/domain/harvest-quadrat'

export const HARVEST_QUADRAT_STORAGE_KEY = 'field-patrol:harvest-quadrat:v1'

export interface ServiceOutcome<T = undefined> {
  ok: boolean
  message: string
  data: ReconciliationData
  value?: T
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

let cache: ReconciliationData | null = null

function readStorage(): ReconciliationData {
  if (cache !== null) return cache
  const fallback = createSeedReconciliation()
  if (typeof window === 'undefined' || !window.localStorage) {
    cache = fallback
    return cache
  }
  const raw = window.localStorage.getItem(HARVEST_QUADRAT_STORAGE_KEY)
  if (!raw) {
    window.localStorage.setItem(HARVEST_QUADRAT_STORAGE_KEY, JSON.stringify(fallback))
    cache = fallback
    return cache
  }
  try {
    const parsed = JSON.parse(raw) as ReconciliationData
    if (!parsed || !Array.isArray(parsed.quadrats) || !parsed.phone) throw new Error('bad shape')
    cache = parsed
    return cache
  } catch {
    window.localStorage.setItem(HARVEST_QUADRAT_STORAGE_KEY, JSON.stringify(fallback))
    cache = fallback
    return cache
  }
}

function persist(data: ReconciliationData): void {
  cache = data
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(HARVEST_QUADRAT_STORAGE_KEY, JSON.stringify(data))
  }
}

/** 返回当前数据的深拷贝（供 Vue 响应式替换） */
export function loadHarvestQuadratData(): ReconciliationData {
  return clone(readStorage())
}

export function resetHarvestQuadratData(): ReconciliationData {
  const seed = createSeedReconciliation()
  persist(seed)
  return clone(seed)
}

export function harvestQuadratStorageKey(): string {
  return HARVEST_QUADRAT_STORAGE_KEY
}

/** 执行一个领域动作：成功才落盘，返回最新快照 */
function run<T>(mutate: (data: ReconciliationData) => hq.HQResult<T>): ServiceOutcome<T> {
  const data = readStorage()
  const result = mutate(data)
  if (result.ok) persist(data)
  return { ok: result.ok, message: result.message, data: clone(data), value: result.value }
}

// ---- 查询（纯派生，直接基于当前持久化数据） ----

export function getQuadratViews(): hq.QuadratView[] {
  return hq.listQuadratViews(readStorage())
}

export function getSummaryPreflight(): hq.SummaryPreflight {
  return hq.preflightSummary(readStorage())
}

export function getReportPacket(reportId: string): ReportPacket | null {
  return hq.buildReportPacket(readStorage(), reportId)
}

export function getLateAttribution(): hq.AttributionCheck[] {
  return hq.checkLateAttribution(readStorage())
}

/** 既有「总结报告」模块里的报告行，供手机端把报告关联进样方核认 */
export function reportModuleOptions(): EntryRow[] {
  return listRows('report')
}

// ---- 手机端动作 ----

export function updatePhoneDevice(patch: Partial<ReconciliationData['phone']>): ServiceOutcome {
  return run((data) => {
    data.phone = { ...data.phone, ...patch }
    return { ok: true as const, message: `本机信息已更新：${data.phone.deviceId} · ${data.phone.operator}` }
  })
}

export function registerZero(quadratId: string, input: hq.RegisterZeroInput = {}): ServiceOutcome<{ quadratId: string; zeroRegisteredAt: string }> {
  return run((data) => hq.registerZeroYield(data, quadratId, input))
}

export function addFieldNote(quadratId: string, input: AddStatementInput): ServiceOutcome<FieldStatement> {
  return run((data) => hq.addFieldStatement(data, quadratId, input))
}

export function confirmFieldNote(statementId: string, by?: string): ServiceOutcome<import('@/domain/harvest-quadrat').FieldStatement> {
  return run((data) => hq.confirmFieldStatement(data, statementId, { by }))
}

export function verifyZero(quadratId: string, input: hq.VerifyZeroInput = {}): ServiceOutcome<ZeroVerification> {
  return run((data) => hq.verifyZeroHarvest(data, quadratId, input))
}

export function addMissingNote(quadratId: string, input: RegisterMissingNoteInput): ServiceOutcome<MissingReportNote> {
  return run((data) => hq.registerMissingNote(data, quadratId, input))
}

export function acceptMissingNote(noteId: string, by?: string): ServiceOutcome<MissingReportNote> {
  return run((data) => hq.acceptMissingNote(data, noteId, { by }))
}

export function registerWeighing(quadratId: string, input: RegisterWeighingInput): ServiceOutcome<WeighingRecord> {
  return run((data) => hq.registerWeighing(data, quadratId, input))
}

export function addReweigh(quadratId: string, input: AddReweighInput): ServiceOutcome<hq.ReweighResult> {
  return run((data) => hq.addReweigh(data, quadratId, input))
}

export function voidWeighing(weighingId: string, reason?: string): ServiceOutcome<WeighingRecord> {
  return run((data) => hq.voidWeighing(data, weighingId, { reason }))
}

export function confirmSummary(input: ConfirmSummaryInput = {}): ServiceOutcome<hq.ConfirmSummaryResult> {
  return run((data) => hq.confirmSummary(data, input))
}

export function addReportLink(input: hq.AddReportLinkInput): ServiceOutcome<HarvestReportLink> {
  return run((data) => hq.addReportLink(data, input))
}

export function addReportLinkFromModule(row: EntryRow): ServiceOutcome<HarvestReportLink> {
  const code = String(row['登记编号'] ?? '')
  const period = String(row['报告周期'] ?? '')
  const title = String(row['问题汇总'] ?? row['报告周期'] ?? '总结报告')
  return addReportLink({
    code,
    title: `${period} · ${title.length > 24 ? title.slice(0, 24) + '…' : title}`,
    period,
    status: String(row.status ?? '草稿'),
    sourceModule: 'report',
    sourceRowId: Number(row.id),
  })
}

export function linkMissingNotes(reportId: string, noteIds: string[]): ServiceOutcome<LinkNotesResult> {
  return run((data) => hq.linkMissingNotes(data, reportId, noteIds))
}

export function openReview(reviewId: string): ServiceOutcome<ReviewCase> {
  return run((data) => hq.openReview(data, reviewId))
}

export function completeReview(reviewId: string, resolution?: string): ServiceOutcome<ReviewCase> {
  return run((data) => hq.completeReview(data, reviewId, { resolution }))
}

export function createAttributionReview(recordId: string): ServiceOutcome<ReviewCase> {
  return run((data) => hq.createAttributionReview(data, recordId))
}

// 便于视图与测试直接复用领域类型/纯函数
export { hq }
