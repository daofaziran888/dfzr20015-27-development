/**
 * 收割测产 · 样方核认域
 *
 * 业务背景（手机端收割测产）：
 * - 被水淹的样方先登记零产，但「实收为零」必须有已确认的称重单（净重 0）或
 *   已确认的现场说明，否则只能停在「零产待核认」。
 * - 尚未过磅 / 未上报的样方没有称重单，列表显示「待报」并说明原因；
 *   报告人员依据「实收缺报说明」办理测产汇总。
 * - 缺面积的样方不能把面积当成 0 去求亩产，亩产一律返回 null 并给出原因。
 * - 有效复称必须保留旧称重单与新结果的来源链：旧单只改状态、永不删除，
 *   并在新单上留存旧测值快照。
 * - 确认汇总时，同一手机上待补发的迟到有效复称会补发进称重链，归属可核对。
 * - 总结报告关联实收缺报说明后生成并开放对应复核；报告结论给出取数依据与
 *   下一次复核事项。
 *
 * 本模块是纯领域逻辑：所有动作就地更新传入的聚合根并返回结果，
 * 持久化与 Vue 交互在 `src/api/harvest-quadrat-service.ts` / 视图层完成。
 */

// ---------------------------------------------------------------------------
// 基础类型
// ---------------------------------------------------------------------------

export interface DeviceInfo {
  /** 手机/设备编号，迟到复称归属核对以它为准 */
  deviceId: string
  label: string
  /** 当前办理人（报告人员） */
  operator: string
}

export type WeighingKind = '初次过磅' | '复称' | '迟到复称'
export type WeighingState = '有效' | '已被替代' | '已作废'
export type WeighingChannel =
  | '现场过磅'
  | '手机开单'
  | '手机补录'
  | '复核复称'
  | '同机补发'
  | '迟到补发'

export interface WeighingSource {
  channel: WeighingChannel
  /** 开单/称重所在手机或设备编号 */
  deviceId: string
  operator: string
  at: string
  note?: string
}

/** 旧测值快照：复称发生时把旧称重的测值与来源原样钉在新单上 */
export interface WeighingSnapshot {
  id: string
  seq: number
  kind: WeighingKind
  netWeightKg: number
  weighedAt: string
  source: WeighingSource
}

export interface WeighingRecord {
  /** 称重单号，如 W-Z01-01 */
  id: string
  quadratId: string
  /** 样方内称重链序号，从 1 开始 */
  seq: number
  kind: WeighingKind
  /** 实收净重（公斤）；真正零收成为 0 */
  netWeightKg: number
  grossWeightKg?: number | null
  tareKg?: number | null
  /** 秤具编号 */
  scaleId?: string
  weighedAt: string
  /** 称重单是否已经确认（零实收证据要求已确认） */
  confirmed: boolean
  status: WeighingState
  source: WeighingSource
  /** 复称单指向被替代的旧称重单 */
  replacesId?: string | null
  /** 旧单被哪张新单替代 */
  supersededBy?: string | null
  reason?: string
  /** 旧测值与旧来源快照，保证旧测值不会无记录消失 */
  previous?: WeighingSnapshot | null
}

export type MissingReason =
  | '水淹绝收'
  | '尚未过磅'
  | '未上报'
  | '漏报'
  | '面积缺失'
  | '其他'

export const MISSING_REASONS: MissingReason[] = [
  '水淹绝收',
  '尚未过磅',
  '未上报',
  '漏报',
  '面积缺失',
  '其他',
]

export interface MissingReportNote {
  /** 实收缺报说明编号，如 MISS-301 */
  id: string
  quadratId: string
  reason: MissingReason
  /** 缺报情况说明正文 */
  explanation: string
  reporter: string
  at: string
  /** 报告人员是否受理 */
  accepted: boolean
  acceptedBy?: string
  acceptedAt?: string
  /** 关联的总结报告 */
  reportId?: string | null
  /** 关联后开放的复核 */
  reviewId?: string | null
}

export interface FieldStatement {
  /** 现场说明编号，如 STMT-Z01-01 */
  id: string
  quadratId: string
  claim: '实收为零' | '有实收' | '情况说明'
  content: string
  author: string
  at: string
  /** 现场说明须经确认才能作为零实收证据 */
  confirmed: boolean
  confirmedBy?: string
  confirmedAt?: string
  cause?: string
}

export interface QuadratInfo {
  /** 样方编号，如 QF-A02-Z01 */
  id: string
  code: string
  /** 所属地块编号 */
  plotCode: string
  name?: string
  crop?: string
  /** 样方面积（亩）；缺失/非法为 null，严禁当作 0 */
  areaMu: number | null
  areaNote?: string
  /** 是否被水淹 */
  flooded: boolean
  /** 水淹后先登记零产的时间 */
  zeroRegisteredAt?: string
  /** 关联的收割测产记录登记编号（HARV-xxxx） */
  linkedHarvestCode?: string
}

export type ReviewKind =
  | '补磅复核'
  | '零实收复核'
  | '面积核实复核'
  | '复称复核'
  | '迟到称重归属核对'

export type ReviewStatus = '待开放' | '已开放' | '已办结'

export interface ReviewCase {
  id: string
  kind: ReviewKind
  quadratId: string
  title: string
  detail: string
  sourceNoteId?: string | null
  sourceWeighingId?: string | null
  status: ReviewStatus
  createdAt: string
  openedAt?: string
  openedBy?: string
  resolvedAt?: string
  resolution?: string
}

export interface HarvestReportLink {
  id: string
  /** 总结报告登记编号，如 REPO-0004 */
  code: string
  title: string
  period: string
  status: string
  sourceModule?: string
  sourceRowId?: number
  /** 已关联的实收缺报说明编号 */
  linkedNoteIds: string[]
  /** 报告决定开放的那笔复核 */
  openedReviewId?: string | null
  /** 最近一次关联办理的汇总编号 */
  summaryId?: string | null
  createdAt: string
}

export interface LateReweighTicket {
  /** 迟到复称补发工单 */
  id: string
  quadratId: string
  /** 归属手机（必须与办理汇总的同一手机一致） */
  deviceId: string
  netWeightKg: number
  reason: string
  operator: string
  weighedAt: string
  /** 触发补发的时机 */
  deliverAt: 'summary-confirm' | 'manual'
  status: '待补发' | '已补发'
  deliveredRecordId?: string | null
  deliveredAt?: string
}

export interface DomainEvent {
  id: string
  at: string
  type: string
  message: string
  deviceId?: string
  actor?: string
  quadratId?: string
}

export interface ZeroVerification {
  quadratId: string
  basis: '已确认零称重' | '已确认现场说明' | '两者齐备'
  evidenceIds: string[]
  verifiedBy: string
  verifiedAt: string
}

export interface QuadratCase {
  info: QuadratInfo
  weighings: WeighingRecord[]
  statements: FieldStatement[]
  missingNotes: MissingReportNote[]
  zeroVerification: ZeroVerification | null
}

export type QuadratDisplayStatus =
  | '零产已核认'
  | '零产待核认'
  | '待报'
  | '已过磅'

export interface BasisRef {
  kind: '称重单' | '复称链' | '现场说明' | '缺报说明' | '零产登记' | '汇总'
  id: string
  label: string
  detail?: string
}

export interface QuadratView {
  quadratId: string
  code: string
  plotCode: string
  name?: string
  crop?: string
  areaMu: number | null
  areaMissing: boolean
  flooded: boolean
  status: QuadratDisplayStatus
  reason: string
  zeroRegisteredAt?: string
  effectiveWeighing: WeighingRecord | null
  /** 按时间/序号排列的完整称重链（含被替代旧单，不删除） */
  weighingChain: WeighingRecord[]
  yieldPerMuKg: number | null
  zeroVerification: ZeroVerification | null
  latestMissingNote: MissingReportNote | null
  hasMissingNote: boolean
  zeroEvidence: ZeroEvidenceEvaluation
  canVerifyZero: boolean
  basisRefs: BasisRef[]
}

export interface ZeroEvidenceEvaluation {
  ok: boolean
  basis: ZeroVerification['basis'] | null
  evidenceIds: string[]
  zeroWeighingIds: string[]
  confirmedStatementIds: string[]
  message: string
}

export interface YieldSummaryLine {
  quadratId: string
  code: string
  plotCode: string
  areaMu: number | null
  areaMissing: boolean
  status: QuadratDisplayStatus
  effectiveWeighingId: string | null
  chainIds: string[]
  /** 计入汇总的实收净重（公斤）；待报样方为 null */
  netWeightKg: number | null
  /** 亩产（公斤/亩）；缺面积或待报时为 null，绝不用 0 面积硬算 */
  yieldPerMuKg: number | null
  zeroConfirmed: boolean
  /** 是否纳入本次汇总的数值/结论范围 */
  included: boolean
  exclusionReason?: string
  basisRefs: BasisRef[]
}

export interface SummaryPendingNote {
  noteId: string
  quadratId: string
  code: string
  reason: MissingReason
  explanation: string
  reporter: string
  at: string
  accepted: boolean
}

export interface LateDeliveryReceipt {
  ticketId: string
  recordId: string
  quadratId: string
  code: string
  deviceId: string
  at: string
}

export interface YieldSummary {
  id: string
  period: string
  confirmedAt: string
  confirmedBy: string
  deviceId: string
  lines: YieldSummaryLine[]
  pendingNotes: SummaryPendingNote[]
  /** 全部已纳入样方的实收净重合计（零产计 0） */
  totalHarvestKg: number
  /** 可计算亩产的样方面积合计；全部缺面积时为 null */
  totalMeasuredAreaMu: number | null
  /** 按面积加权的汇总亩产；面积不足时为 null */
  weightedYieldPerMuKg: number | null
  zeroQuadratIds: string[]
  lateDeliveries: LateDeliveryReceipt[]
  status: '已确认'
}

export interface AttributionCheck {
  recordId: string
  ticketId: string
  quadratId: string
  code: string
  recordDeviceId: string
  ticketDeviceId: string
  currentPhoneDeviceId: string
  quadratExists: boolean
  belongsToSamePhone: boolean
  ok: boolean
  message: string
}

export interface ReportPacket {
  report: HarvestReportLink
  summary: YieldSummary | null
  dataBasis: BasisRef[]
  basisText: string[]
  zeroChecks: Array<{
    quadratId: string
    code: string
    verified: boolean
    basis: string
    evidenceIds: string[]
    message: string
  }>
  lateAttribution: AttributionCheck[]
  missingHandling: Array<{
    noteId: string
    quadratId: string
    code: string
    reason: MissingReason
    explanation: string
    reportLinked: boolean
    reviewId?: string | null
    reviewStatus?: ReviewStatus
  }>
  nextReviewItems: Array<{
    reviewId?: string
    kind: ReviewKind | '补磅事项' | '面积补录' | '汇总后复称'
    quadratId: string
    code: string
    action: string
  }>
  narrative: string[]
}

export interface ReconciliationData {
  version: 1
  period: string
  phone: DeviceInfo
  quadrats: QuadratCase[]
  reports: HarvestReportLink[]
  reviews: ReviewCase[]
  lateTickets: LateReweighTicket[]
  summaries: YieldSummary[]
  events: DomainEvent[]
  /** 运行时新单据的编号序列 */
  seq: number
}

export interface HQResult<T = undefined> {
  ok: boolean
  message: string
  value?: T
}

// ---------------------------------------------------------------------------
// 时间与编号
// ---------------------------------------------------------------------------

export function formatStamp(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

export function allocId(data: ReconciliationData, prefix: string): string {
  data.seq += 1
  return `${prefix}-${String(data.seq).padStart(4, '0')}`
}

function cloneSource(source: WeighingSource): WeighingSource {
  return { ...source }
}

function addEvent(
  data: ReconciliationData,
  type: string,
  message: string,
  extra: Partial<Pick<DomainEvent, 'deviceId' | 'actor' | 'quadratId' | 'at'>> = {},
): DomainEvent {
  const event: DomainEvent = {
    id: allocId(data, 'EVT'),
    at: extra.at ?? formatStamp(),
    type,
    message,
    deviceId: extra.deviceId ?? data.phone.deviceId,
    actor: extra.actor ?? data.phone.operator,
    quadratId: extra.quadratId,
  }
  data.events.push(event)
  return event
}

// ---------------------------------------------------------------------------
// 面积与亩产：缺面积绝不按零面积计算
// ---------------------------------------------------------------------------

/** 把面积输入解析为正亩数；空值、非数字、<=0 一律视为面积缺失（null） */
export function parseAreaMu(value: unknown): number | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : null
  const text = String(value).trim()
  if (!text) return null
  const n = Number(text)
  if (!Number.isFinite(n) || n <= 0) return null
  return n
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100
}

/**
 * 样方亩产（公斤/亩）= 实收净重 / 样方面积。
 * 面积缺失或非法时返回 null —— 调用方必须展示「面积缺失，无法计算」，
 * 禁止用 0 面积参与除法或把缺面积记成 0 亩产。
 */
export function computeYieldPerMu(netWeightKg: number, areaMu: number | null): number | null {
  if (!Number.isFinite(netWeightKg) || netWeightKg < 0) return null
  if (areaMu === null || !Number.isFinite(areaMu) || areaMu <= 0) return null
  return round1(netWeightKg / areaMu)
}

/** 兼容别名：部分调用方习惯把规则叫 yieldPerMu */
export const yieldPerMu = computeYieldPerMu

// ---------------------------------------------------------------------------
// 样方查询与状态推导
// ---------------------------------------------------------------------------

export function getQuadratCase(data: ReconciliationData, quadratId: string): QuadratCase | undefined {
  return data.quadrats.find((item) => item.info.id === quadratId)
}

export function requireQuadratCase(data: ReconciliationData, quadratId: string): QuadratCase {
  const quadrat = getQuadratCase(data, quadratId)
  if (!quadrat) throw new Error(`没有找到样方 ${quadratId}`)
  return quadrat
}

/** 当前有效称重单：状态为「有效」中序号最大的一张（被替代/作废单不算） */
export function effectiveWeighing(caseItem: QuadratCase): WeighingRecord | null {
  const valid = caseItem.weighings.filter((w) => w.status === '有效')
  if (!valid.length) return null
  return valid.reduce((head, w) => (w.seq > head.seq ? w : head), valid[0])
}

/** 称重链按序号排列（保留全部旧单） */
export function weighingChain(caseItem: QuadratCase): WeighingRecord[] {
  return [...caseItem.weighings].sort((a, b) => a.seq - b.seq)
}

/** 评估零实收证据：已确认的零称重单 或 已确认的零收现场说明 */
export function evaluateZeroEvidence(caseItem: QuadratCase): ZeroEvidenceEvaluation {
  const zeroWeighingIds = caseItem.weighings
    .filter((w) => w.netWeightKg === 0 && w.confirmed && w.status !== '已作废')
    .map((w) => w.id)
  const confirmedStatementIds = caseItem.statements
    .filter((s) => s.confirmed && s.claim === '实收为零')
    .map((s) => s.id)

  const hasWeighing = zeroWeighingIds.length > 0
  const hasStatement = confirmedStatementIds.length > 0
  let basis: ZeroVerification['basis'] | null = null
  if (hasWeighing && hasStatement) basis = '两者齐备'
  else if (hasWeighing) basis = '已确认零称重'
  else if (hasStatement) basis = '已确认现场说明'

  const evidenceIds = [...zeroWeighingIds, ...confirmedStatementIds]
  let message: string
  if (basis) {
    message = `零实收证据齐备（${basis}：${evidenceIds.join('、')}）`
  } else {
    message = '实收为零必须有已确认的称重单（净重 0）或已确认的现场说明'
  }
  return { ok: Boolean(basis), basis, evidenceIds, zeroWeighingIds, confirmedStatementIds, message }
}

function latestMissingNote(caseItem: QuadratCase): MissingReportNote | null {
  if (!caseItem.missingNotes.length) return null
  return [...caseItem.missingNotes].sort((a, b) => (a.at < b.at ? 1 : -1))[0]
}

function buildBasisRefs(caseItem: QuadratCase): BasisRef[] {
  const refs: BasisRef[] = []
  for (const w of weighingChain(caseItem)) {
    refs.push({
      kind: '称重单',
      id: w.id,
      label: `${w.id} · ${w.kind} · 净重 ${w.netWeightKg} 公斤${w.status === '已被替代' ? '（已被复称替代，旧值保留）' : ` · ${w.status}`}`,
      detail: `来源 ${w.source.channel} / 设备 ${w.source.deviceId} / ${w.source.operator} / ${w.source.at}`,
    })
  }
  for (const s of caseItem.statements) {
    refs.push({
      kind: '现场说明',
      id: s.id,
      label: `${s.id} · ${s.claim} · ${s.author} · ${s.at}${s.confirmed ? '（已确认）' : '（待确认）'}`,
      detail: s.content,
    })
  }
  for (const n of caseItem.missingNotes) {
    refs.push({
      kind: '缺报说明',
      id: n.id,
      label: `${n.id} · ${n.reason} · ${n.reporter} · ${n.at}${n.accepted ? '（已受理）' : '（待受理）'}`,
      detail: n.explanation,
    })
  }
  if (caseItem.info.zeroRegisteredAt) {
    refs.push({
      kind: '零产登记',
      id: `ZERO-REG-${caseItem.info.id}`,
      label: `水淹/零产先登记 · ${caseItem.info.zeroRegisteredAt}`,
      detail: caseItem.info.flooded ? '样方被水淹，按规则先登记零产' : '样方先登记零产',
    })
  }
  if (caseItem.zeroVerification) {
    refs.push({
      kind: '现场说明',
      id: `ZERO-VERIFY-${caseItem.info.id}`,
      label: `零实收核认 · ${caseItem.zeroVerification.basis} · ${caseItem.zeroVerification.verifiedBy} · ${caseItem.zeroVerification.verifiedAt}`,
      detail: `证据：${caseItem.zeroVerification.evidenceIds.join('、')}`,
    })
  }
  return refs
}

/** 推导样方在手机列表上的核认状态、待报原因与取数依据 */
export function buildQuadratView(caseItem: QuadratCase): QuadratView {
  const info = caseItem.info
  const chain = weighingChain(caseItem)
  const effective = effectiveWeighing(caseItem)
  const evidence = evaluateZeroEvidence(caseItem)
  const note = latestMissingNote(caseItem)
  const areaMissing = info.areaMu === null
  const yieldPerMu = effective ? computeYieldPerMu(effective.netWeightKg, info.areaMu) : null

  let status: QuadratDisplayStatus
  let reason: string

  if (caseItem.zeroVerification) {
    status = '零产已核认'
    reason = `零实收已核认（${caseItem.zeroVerification.basis}），可按零产纳入汇总`
    if (areaMissing) reason += '；样方缺面积，亩产不按零面积计算'
  } else if (
    info.zeroRegisteredAt ||
    (effective !== null && effective.netWeightKg === 0) ||
    evidence.confirmedStatementIds.length > 0
  ) {
    status = '零产待核认'
    reason = info.flooded
      ? '样方被水淹已先登记零产，但尚缺已确认的零称重或现场说明，需核认后才能汇总'
      : '已登记零产/零称重，但尚未完成零实收核认'
    if (!evidence.ok) reason = evidence.message
  } else if (!effective) {
    status = '待报'
    if (note) {
      reason = `尚无称重资料（未过磅/无称重单）；已登记实收缺报说明「${note.reason}」：${note.explanation}`
    } else {
      reason = '没有称重资料：样方尚未过磅、没有称重单，显示待报并需登记实收缺报说明'
    }
  } else if (areaMissing) {
    status = '已过磅'
    reason = `已有有效称重单 ${effective.id}（净重 ${effective.netWeightKg} 公斤），但样方缺面积（面积未回填），不能用零面积求亩产，需补录面积`
  } else {
    status = '已过磅'
    reason = `已过磅：有效称重单 ${effective.id}，净重 ${effective.netWeightKg} 公斤，折算亩产 ${yieldPerMu ?? '—'} 公斤/亩`
  }

  return {
    quadratId: info.id,
    code: info.code,
    plotCode: info.plotCode,
    name: info.name,
    crop: info.crop,
    areaMu: info.areaMu,
    areaMissing,
    flooded: info.flooded,
    status,
    reason,
    zeroRegisteredAt: info.zeroRegisteredAt,
    effectiveWeighing: effective,
    weighingChain: chain,
    yieldPerMuKg: yieldPerMu,
    zeroVerification: caseItem.zeroVerification,
    latestMissingNote: note,
    hasMissingNote: caseItem.missingNotes.length > 0,
    zeroEvidence: evidence,
    canVerifyZero: evidence.ok,
    basisRefs: buildBasisRefs(caseItem),
  }
}

export function listQuadratViews(data: ReconciliationData): QuadratView[] {
  return data.quadrats.map(buildQuadratView)
}

// ---------------------------------------------------------------------------
// 动作：零产登记 / 现场说明 / 零实收核认
// ---------------------------------------------------------------------------

export interface RegisterZeroInput {
  at?: string
  actor?: string
  deviceId?: string
  note?: string
}

/** 被水淹样方先登记零产（ provisional，不等于完成核认） */
export function registerZeroYield(
  data: ReconciliationData,
  quadratId: string,
  input: RegisterZeroInput = {},
): HQResult<{ quadratId: string; zeroRegisteredAt: string }> {
  const quadrat = requireQuadratCase(data, quadratId)
  const at = input.at ?? formatStamp()
  if (!quadrat.info.zeroRegisteredAt) quadrat.info.zeroRegisteredAt = at
  addEvent(
    data,
    '零产登记',
    `样方 ${quadrat.info.code}${quadrat.info.flooded ? '被水淹' : ''}先登记零产，等待零实收核认`,
    { at, quadratId, actor: input.actor, deviceId: input.deviceId },
  )
  return { ok: true, message: `样方 ${quadrat.info.code} 已先登记零产，尚需核认零实收证据`, value: { quadratId, zeroRegisteredAt: quadrat.info.zeroRegisteredAt } }
}

export interface AddStatementInput {
  content: string
  author: string
  at?: string
  claim?: FieldStatement['claim']
  cause?: string
  confirmed?: boolean
  confirmedBy?: string
  confirmedAt?: string
  actor?: string
  deviceId?: string
}

export function addFieldStatement(
  data: ReconciliationData,
  quadratId: string,
  input: AddStatementInput,
): HQResult<FieldStatement> {
  const quadrat = requireQuadratCase(data, quadratId)
  const content = input.content?.trim()
  const author = input.author?.trim()
  if (!content) return { ok: false, message: '现场说明内容不能为空' }
  if (!author) return { ok: false, message: '请填写现场说明撰写人' }
  const at = input.at ?? formatStamp()
  const confirmed = input.confirmed ?? false
  const statement: FieldStatement = {
    id: allocId(data, 'STMT'),
    quadratId,
    claim: input.claim ?? '实收为零',
    content,
    author,
    at,
    confirmed,
    confirmedBy: confirmed ? input.confirmedBy ?? data.phone.operator : undefined,
    confirmedAt: confirmed ? input.confirmedAt ?? at : undefined,
    cause: input.cause,
  }
  quadrat.statements.push(statement)
  addEvent(
    data,
    '现场说明',
    `样方 ${quadrat.info.code} 登记现场说明 ${statement.id}（${statement.claim}${confirmed ? '，已确认' : '，待确认'}）`,
    { at, quadratId, actor: input.actor ?? author, deviceId: input.deviceId },
  )
  return { ok: true, message: `现场说明 ${statement.id} 已登记${confirmed ? '并确认' : '，等待确认'}`, value: statement }
}

export function confirmFieldStatement(
  data: ReconciliationData,
  statementId: string,
  input: { by?: string; at?: string } = {},
): HQResult<FieldStatement> {
  for (const quadrat of data.quadrats) {
    const statement = quadrat.statements.find((s) => s.id === statementId)
    if (statement) {
      if (statement.confirmed) return { ok: true, message: `现场说明 ${statementId} 已处于确认状态`, value: statement }
      const at = input.at ?? formatStamp()
      statement.confirmed = true
      statement.confirmedBy = input.by ?? data.phone.operator
      statement.confirmedAt = at
      addEvent(data, '现场说明确认', `现场说明 ${statementId} 经 ${statement.confirmedBy} 确认可作为零实收依据`, { at, quadratId: quadrat.info.id, actor: statement.confirmedBy })
      return { ok: true, message: `现场说明 ${statementId} 已确认`, value: statement }
    }
  }
  return { ok: false, message: `没有找到现场说明 ${statementId}` }
}

export interface VerifyZeroInput {
  verifiedBy?: string
  at?: string
  /** 核认时可一并提交一份已确认的现场说明 */
  statement?: Omit<AddStatementInput, 'confirmed'> & { confirmed?: boolean }
  deviceId?: string
}

/**
 * 样方核认：核认一笔真正零收成。
 * 必须存在已确认零称重或已确认现场说明，否则拒绝。
 */
export function verifyZeroHarvest(
  data: ReconciliationData,
  quadratId: string,
  input: VerifyZeroInput = {},
): HQResult<ZeroVerification> {
  const quadrat = requireQuadratCase(data, quadratId)
  if (input.statement) {
    const result = addFieldStatement(data, quadratId, {
      ...input.statement,
      confirmed: input.statement.confirmed ?? true,
      confirmedBy: input.statement.confirmedBy ?? input.verifiedBy ?? data.phone.operator,
      at: input.statement.at ?? input.at,
      deviceId: input.deviceId,
    })
    if (!result.ok || !result.value) return { ok: false, message: result.message }
  }
  const evidence = evaluateZeroEvidence(quadrat)
  if (!evidence.ok || !evidence.basis) {
    return { ok: false, message: `样方 ${quadrat.info.code} ${evidence.message}，不能核认实收为零` }
  }
  const at = input.at ?? formatStamp()
  const verification: ZeroVerification = {
    quadratId,
    basis: evidence.basis,
    evidenceIds: evidence.evidenceIds,
    verifiedBy: input.verifiedBy ?? data.phone.operator,
    verifiedAt: at,
  }
  quadrat.zeroVerification = verification
  addEvent(
    data,
    '零实收核认',
    `样方 ${quadrat.info.code} 核认实收为零（依据：${verification.basis}，证据 ${evidence.evidenceIds.join('、')}）`,
    { at, quadratId, actor: verification.verifiedBy, deviceId: input.deviceId },
  )
  return { ok: true, message: `样方 ${quadrat.info.code} 已核认零实收（${verification.basis}）`, value: verification }
}

// 可能被测试/界面使用的别名
export const verifyZero = verifyZeroHarvest
export const confirmZeroYield = verifyZeroHarvest
export const recognizeZeroHarvest = verifyZeroHarvest

// ---------------------------------------------------------------------------
// 动作：实收缺报说明 / 待报
// ---------------------------------------------------------------------------

export interface RegisterMissingNoteInput {
  reason?: MissingReason
  explanation: string
  reporter: string
  at?: string
  accepted?: boolean
  acceptedBy?: string
  actor?: string
  deviceId?: string
}

/** 登记一笔实收缺报说明；没有称重资料的样方据此显示「待报」及原因 */
export function registerMissingNote(
  data: ReconciliationData,
  quadratId: string,
  input: RegisterMissingNoteInput,
): HQResult<MissingReportNote> {
  const quadrat = requireQuadratCase(data, quadratId)
  const explanation = input.explanation?.trim()
  const reporter = input.reporter?.trim()
  if (!explanation) return { ok: false, message: '实收缺报说明必须填写缺报原因与情况' }
  if (!reporter) return { ok: false, message: '请填写缺报说明报告人' }
  const hasWeighing = quadrat.weighings.some((w) => w.status !== '已作废')
  const reason: MissingReason = input.reason ?? (hasWeighing ? '其他' : '尚未过磅')
  const at = input.at ?? formatStamp()
  const accepted = input.accepted ?? false
  const note: MissingReportNote = {
    id: allocId(data, 'MISS'),
    quadratId,
    reason,
    explanation,
    reporter,
    at,
    accepted,
    acceptedBy: accepted ? input.acceptedBy ?? data.phone.operator : undefined,
    acceptedAt: accepted ? at : undefined,
    reportId: null,
    reviewId: null,
  }
  quadrat.missingNotes.push(note)
  addEvent(
    data,
    '实收缺报说明',
    `样方 ${quadrat.info.code} 登记实收缺报说明 ${note.id}（${reason}）：${explanation}`,
    { at, quadratId, actor: input.actor ?? reporter, deviceId: input.deviceId },
  )
  return { ok: true, message: `实收缺报说明 ${note.id} 已登记，样方 ${quadrat.info.code} 标记为待报`, value: note }
}

export const reportMissing = registerMissingNote
export const registerMissingReport = registerMissingNote
export const fileMissingExplanation = registerMissingNote

export function acceptMissingNote(
  data: ReconciliationData,
  noteId: string,
  input: { by?: string; at?: string } = {},
): HQResult<MissingReportNote> {
  for (const quadrat of data.quadrats) {
    const note = quadrat.missingNotes.find((item) => item.id === noteId)
    if (note) {
      if (note.accepted) return { ok: true, message: `缺报说明 ${noteId} 已受理`, value: note }
      const at = input.at ?? formatStamp()
      note.accepted = true
      note.acceptedBy = input.by ?? data.phone.operator
      note.acceptedAt = at
      addEvent(data, '缺报受理', `实收缺报说明 ${noteId} 经 ${note.acceptedBy} 受理，可用于测产汇总`, {
        at,
        quadratId: quadrat.info.id,
        actor: note.acceptedBy,
      })
      return { ok: true, message: `缺报说明 ${noteId} 已受理`, value: note }
    }
  }
  return { ok: false, message: `没有找到实收缺报说明 ${noteId}` }
}

// ---------------------------------------------------------------------------
// 动作：称重单与有效复称（来源链不可销毁）
// ---------------------------------------------------------------------------

export interface RegisterWeighingInput {
  netWeightKg: number | string
  grossWeightKg?: number | string | null
  tareKg?: number | string | null
  scaleId?: string
  weighedAt?: string
  operator?: string
  deviceId?: string
  confirmed?: boolean
  kind?: WeighingKind
  channel?: WeighingChannel
  reason?: string
}

function toNonNegativeNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = typeof value === 'number' ? value : Number(String(value).trim())
  return Number.isFinite(n) && n >= 0 ? n : null
}

/** 开具一张称重单（初次过磅）。称重单是样方实收的原始凭据 */
export function registerWeighing(
  data: ReconciliationData,
  quadratId: string,
  input: RegisterWeighingInput,
): HQResult<WeighingRecord> {
  const quadrat = requireQuadratCase(data, quadratId)
  const net = toNonNegativeNumber(input.netWeightKg)
  if (net === null) return { ok: false, message: '称重净重必须是不小于 0 的数字（公斤）' }
  const at = input.weighedAt ?? formatStamp()
  const seq = quadrat.weighings.reduce((max, w) => Math.max(max, w.seq), 0) + 1
  const id = allocId(data, 'W')
  const record: WeighingRecord = {
    id,
    quadratId,
    seq,
    kind: input.kind ?? (seq === 1 ? '初次过磅' : '复称'),
    netWeightKg: net,
    grossWeightKg: toNonNegativeNumber(input.grossWeightKg),
    tareKg: toNonNegativeNumber(input.tareKg),
    scaleId: input.scaleId?.trim() || undefined,
    weighedAt: at,
    confirmed: input.confirmed ?? true,
    status: '有效',
    source: {
      channel: input.channel ?? '手机开单',
      deviceId: input.deviceId ?? data.phone.deviceId,
      operator: input.operator ?? data.phone.operator,
      at,
      note: input.reason,
    },
    replacesId: null,
    supersededBy: null,
    reason: input.reason,
    previous: null,
  }
  quadrat.weighings.push(record)
  addEvent(
    data,
    '称重开单',
    `样方 ${quadrat.info.code} 开具称重单 ${id}（${record.kind}）：净重 ${net} 公斤，来源 ${record.source.channel}/${record.source.deviceId}`,
    { at, quadratId, actor: record.source.operator, deviceId: record.source.deviceId },
  )
  return { ok: true, message: `称重单 ${id} 已登记，净重 ${net} 公斤`, value: record }
}

export interface AddReweighInput {
  netWeightKg: number | string
  reason?: string
  operator?: string
  deviceId?: string
  at?: string
  weighedAt?: string
  channel?: WeighingChannel
  kind?: WeighingKind
}

export interface ReweighResult {
  record: WeighingRecord
  previous: WeighingSnapshot
  oldRecord: WeighingRecord
}

/**
 * 补一笔有效复称：
 * - 必须存在旧称重单（没有旧测值不允许凭空复称）；
 * - 旧单状态改为「已被替代」但完整保留，新单写入旧测值快照与旧来源；
 * - 新单为当前有效测值，来源（手机/设备/操作人/时间/渠道）齐全。
 */
export function addReweigh(
  data: ReconciliationData,
  quadratId: string,
  input: AddReweighInput,
): HQResult<ReweighResult> {
  const quadrat = requireQuadratCase(data, quadratId)
  const net = toNonNegativeNumber(input.netWeightKg)
  if (net === null) return { ok: false, message: '复称结果必须是不小于 0 的数字（公斤）' }

  const oldRecord = effectiveWeighing(quadrat) ?? [...quadrat.weighings].filter((w) => w.status !== '已作废').sort((a, b) => b.seq - a.seq)[0]
  if (!oldRecord) {
    return { ok: false, message: `样方 ${quadrat.info.code} 还没有旧称重单，复称必须保留旧称重来源，请先登记初次过磅` }
  }

  const at = input.at ?? formatStamp()
  const weighedAt = input.weighedAt ?? at
  const previous: WeighingSnapshot = {
    id: oldRecord.id,
    seq: oldRecord.seq,
    kind: oldRecord.kind,
    netWeightKg: oldRecord.netWeightKg,
    weighedAt: oldRecord.weighedAt,
    source: cloneSource(oldRecord.source),
  }
  const seq = quadrat.weighings.reduce((max, w) => Math.max(max, w.seq), 0) + 1
  const newId = allocId(data, 'W')
  const record: WeighingRecord = {
    id: newId,
    quadratId,
    seq,
    kind: input.kind ?? '复称',
    netWeightKg: net,
    weighedAt,
    confirmed: true,
    status: '有效',
    source: {
      channel: input.channel ?? '复核复称',
      deviceId: input.deviceId ?? data.phone.deviceId,
      operator: input.operator ?? data.phone.operator,
      at,
      note: input.reason,
    },
    replacesId: oldRecord.id,
    supersededBy: null,
    reason: input.reason ?? '有效复称：保留旧称重与新结果来源',
    previous,
  }

  oldRecord.status = '已被替代'
  oldRecord.supersededBy = newId
  quadrat.weighings.push(record)

  addEvent(
    data,
    '有效复称',
    `样方 ${quadrat.info.code} 复称单 ${newId} 替代旧单 ${oldRecord.id}：旧测值 ${oldRecord.netWeightKg} 公斤（来源 ${oldRecord.source.channel}/${oldRecord.source.deviceId}/${oldRecord.source.operator}）已保留；新测值 ${net} 公斤（来源 ${record.source.channel}/${record.source.deviceId}）`,
    { at, quadratId, actor: record.source.operator, deviceId: record.source.deviceId },
  )
  return {
    ok: true,
    message: `有效复称 ${newId} 已登记：旧单 ${oldRecord.id} 及旧测值已保留，当前有效测值 ${net} 公斤`,
    value: { record, previous, oldRecord },
  }
}

export const recordReweigh = addReweigh
export const reweigh = addReweigh
export const addReWeigh = addReweigh

/** 作废一张称重单（仅作标记，不删除记录；复称链仍可追溯） */
export function voidWeighing(
  data: ReconciliationData,
  weighingId: string,
  input: { reason?: string; by?: string; at?: string } = {},
): HQResult<WeighingRecord> {
  for (const quadrat of data.quadrats) {
    const record = quadrat.weighings.find((w) => w.id === weighingId)
    if (record) {
      record.status = '已作废'
      record.reason = input.reason ?? record.reason
      addEvent(data, '称重作废', `称重单 ${weighingId} 作废（记录保留）：${input.reason ?? '未填写原因'}`, {
        at: input.at ?? formatStamp(),
        quadratId: quadrat.info.id,
        actor: input.by ?? data.phone.operator,
      })
      return { ok: true, message: `称重单 ${weighingId} 已作废，历史记录仍保留`, value: record }
    }
  }
  return { ok: false, message: `没有找到称重单 ${weighingId}` }
}

// ---------------------------------------------------------------------------
// 迟到复称补发与归属核对
// ---------------------------------------------------------------------------

/**
 * 补发待补发的迟到复称工单。
 * 默认只补发归属当前手机（data.phone.deviceId）且触发时机为 summary-confirm 的工单；
 * 显式传入 deviceId 可覆盖（用于测试跨机归属）。
 */
export function deliverLateReweighs(
  data: ReconciliationData,
  input: { deviceId?: string; at?: string; ticketId?: string; includeManual?: boolean } = {},
): HQResult<LateDeliveryReceipt[]> {
  const currentDevice = input.deviceId ?? data.phone.deviceId
  const at = input.at ?? formatStamp()
  const receipts: LateDeliveryReceipt[] = []

  const tickets = data.lateTickets.filter((ticket) => {
    if (ticket.status === '已补发') return false
    if (input.ticketId) return ticket.id === input.ticketId
    if (!input.includeManual && ticket.deliverAt !== 'summary-confirm') return false
    return ticket.deviceId === currentDevice
  })

  for (const ticket of tickets) {
    const quadrat = getQuadratCase(data, ticket.quadratId)
    if (!quadrat) {
      return { ok: false, message: `迟到复称工单 ${ticket.id} 归属样方 ${ticket.quadratId} 不存在，无法补发` }
    }
    const result = addReweigh(data, ticket.quadratId, {
      netWeightKg: ticket.netWeightKg,
      reason: ticket.reason,
      operator: ticket.operator,
      deviceId: ticket.deviceId,
      at,
      weighedAt: ticket.weighedAt,
      channel: '同机补发',
      kind: '迟到复称',
    })
    if (!result.ok || !result.value) return { ok: false, message: result.message }
    const record = result.value.record
    ticket.status = '已补发'
    ticket.deliveredRecordId = record.id
    ticket.deliveredAt = at
    receipts.push({
      ticketId: ticket.id,
      recordId: record.id,
      quadratId: ticket.quadratId,
      code: quadrat.info.code,
      deviceId: ticket.deviceId,
      at,
    })
    addEvent(
      data,
      '迟到复称补发',
      `确认汇总时同一手机 ${ticket.deviceId} 的测产详情页补发迟到有效复称 ${record.id}（工单 ${ticket.id}，样方 ${quadrat.info.code}，净重 ${ticket.netWeightKg} 公斤），旧称重链完整保留`,
      { at, quadratId: ticket.quadratId, actor: ticket.operator, deviceId: ticket.deviceId },
    )
  }

  return { ok: true, message: `已补发 ${receipts.length} 笔迟到有效复称`, value: receipts }
}

/** 核对迟到称重的归属：工单、复称单、样方、手机四者必须一致 */
export function checkLateAttribution(data: ReconciliationData, recordId?: string): AttributionCheck[] {
  const checks: AttributionCheck[] = []
  for (const ticket of data.lateTickets) {
    if (!ticket.deliveredRecordId) continue
    if (recordId && ticket.deliveredRecordId !== recordId && ticket.id !== recordId) continue
    const quadrat = getQuadratCase(data, ticket.quadratId)
    const record = quadrat?.weighings.find((w) => w.id === ticket.deliveredRecordId)
    const recordDevice = record?.source.deviceId ?? ''
    const quadratExists = Boolean(quadrat)
    const belongsToSamePhone = ticket.deviceId === data.phone.deviceId && recordDevice === data.phone.deviceId
    const consistent =
      quadratExists &&
      Boolean(record) &&
      record!.quadratId === ticket.quadratId &&
      recordDevice === ticket.deviceId
    const ok = consistent && belongsToSamePhone
    const message = !quadratExists
      ? `迟到称重 ${ticket.deliveredRecordId} 找不到归属样方 ${ticket.quadratId}`
      : !record
        ? `迟到工单 ${ticket.id} 缺少已补发复称单 ${ticket.deliveredRecordId}`
        : !consistent
          ? `迟到称重归属不一致：工单设备 ${ticket.deviceId} / 复称单设备 ${recordDevice} / 样方 ${ticket.quadratId}`
          : !belongsToSamePhone
            ? `迟到称重属于手机 ${ticket.deviceId}，与当前办理手机 ${data.phone.deviceId} 不一致`
            : `迟到称重 ${record!.id} 归属样方 ${quadrat!.info.code} 与本机 ${data.phone.deviceId} 一致`
    checks.push({
      recordId: ticket.deliveredRecordId,
      ticketId: ticket.id,
      quadratId: ticket.quadratId,
      code: quadrat?.info.code ?? ticket.quadratId,
      recordDeviceId: recordDevice,
      ticketDeviceId: ticket.deviceId,
      currentPhoneDeviceId: data.phone.deviceId,
      quadratExists,
      belongsToSamePhone,
      ok,
      message,
    })
  }
  return checks
}

// ---------------------------------------------------------------------------
// 测产汇总
// ---------------------------------------------------------------------------

export interface SummaryPreflight {
  blockers: string[]
  dueLateTickets: LateReweighTicket[]
  views: QuadratView[]
}

/** 汇总前检查：零实收必须核认、无称重样方必须有缺报说明 */
export function preflightSummary(data: ReconciliationData): SummaryPreflight {
  const views = listQuadratViews(data)
  const blockers: string[] = []
  for (const view of views) {
    if (view.status === '零产待核认') {
      blockers.push(`样方 ${view.code} 为零收成但尚未完成零实收核认（${view.zeroEvidence.message}）`)
    }
    if (view.status === '待报' && !view.hasMissingNote) {
      blockers.push(`样方 ${view.code} 尚未过磅、没有称重资料，也未登记实收缺报说明，应先显示待报并补说明`)
    }
  }
  const dueLateTickets = data.lateTickets.filter(
    (t) => t.status === '待补发' && t.deliverAt === 'summary-confirm' && t.deviceId === data.phone.deviceId,
  )
  return { blockers, dueLateTickets, views }
}

function buildSummaryLine(data: ReconciliationData, view: QuadratView): YieldSummaryLine {
  const caseItem = getQuadratCase(data, view.quadratId)!
  const chainIds = view.weighingChain.map((w) => w.id)
  const base: YieldSummaryLine = {
    quadratId: view.quadratId,
    code: view.code,
    plotCode: view.plotCode,
    areaMu: view.areaMu,
    areaMissing: view.areaMissing,
    status: view.status,
    effectiveWeighingId: view.effectiveWeighing?.id ?? null,
    chainIds,
    netWeightKg: null,
    yieldPerMuKg: null,
    zeroConfirmed: Boolean(view.zeroVerification),
    included: false,
    basisRefs: view.basisRefs,
  }

  if (view.zeroVerification) {
    base.included = true
    base.netWeightKg = 0
    // 面积有效才给 0 亩产；面积缺失保持 null，绝不按零面积求亩产
    base.yieldPerMuKg = view.areaMu === null ? null : 0
    if (view.areaMissing) {
      base.exclusionReason = '零实收已核认（计 0 公斤），但样方缺面积，亩产不按零面积计算，待补面积'
    }
    return base
  }

  if (view.effectiveWeighing) {
    const weight = view.effectiveWeighing.netWeightKg
    base.netWeightKg = weight
    base.yieldPerMuKg = computeYieldPerMu(weight, view.areaMu)
    base.included = true
    if (view.areaMissing) {
      base.exclusionReason = `已有有效称重 ${view.effectiveWeighing.id}（净重 ${weight} 公斤），但样方缺面积，不能用零面积求亩产，亩产留空待补`
    }
    return base
  }

  base.included = false
  base.exclusionReason = view.latestMissingNote
    ? `待报：${view.latestMissingNote.reason}（${view.latestMissingNote.id}）——${view.latestMissingNote.explanation}`
    : '待报：尚未过磅，没有称重资料'
  return base
}

export interface ConfirmSummaryInput {
  period?: string
  confirmedBy?: string
  deviceId?: string
  at?: string
  /** 测试/演示可关闭迟到补发 */
  deliverLate?: boolean
}

export interface ConfirmSummaryResult {
  summary: YieldSummary
  deliveries: LateDeliveryReceipt[]
  attribution: AttributionCheck[]
}

/**
 * 办理测产汇总（手机端确认）。
 * 顺序：预检拦截 → 同机补发迟到有效复称 → 按最新称重链生成汇总快照。
 */
export function confirmSummary(
  data: ReconciliationData,
  input: ConfirmSummaryInput = {},
): HQResult<ConfirmSummaryResult> {
  const preflight = preflightSummary(data)
  if (preflight.blockers.length) {
    return { ok: false, message: `不能确认汇总：\n${preflight.blockers.join('\n')}` }
  }

  const at = input.at ?? formatStamp()
  let deliveries: LateDeliveryReceipt[] = []
  if (input.deliverLate !== false) {
    const deliveryResult = deliverLateReweighs(data, {
      deviceId: input.deviceId ?? data.phone.deviceId,
      at,
    })
    if (!deliveryResult.ok || !deliveryResult.value) {
      return { ok: false, message: deliveryResult.message }
    }
    deliveries = deliveryResult.value
  }

  const views = listQuadratViews(data)
  const lines = views.map((view) => buildSummaryLine(data, view))
  const pendingNotes: SummaryPendingNote[] = []
  for (const view of views) {
    if (!view.effectiveWeighing && view.latestMissingNote) {
      const n = view.latestMissingNote
      pendingNotes.push({
        noteId: n.id,
        quadratId: view.quadratId,
        code: view.code,
        reason: n.reason,
        explanation: n.explanation,
        reporter: n.reporter,
        at: n.at,
        accepted: n.accepted,
      })
    }
  }

  const totalHarvestKg = round2(lines.reduce((sum, line) => sum + (line.netWeightKg ?? 0), 0))
  const areaKnownLines = lines.filter((line) => line.included && line.areaMu !== null && line.netWeightKg !== null)
  const totalMeasuredAreaMu = areaKnownLines.length
    ? round2(areaKnownLines.reduce((sum, line) => sum + (line.areaMu ?? 0), 0))
    : null
  const areaWeight = areaKnownLines.reduce((sum, line) => sum + (line.netWeightKg ?? 0), 0)
  const weightedYieldPerMuKg =
    totalMeasuredAreaMu !== null && totalMeasuredAreaMu > 0 ? round1(areaWeight / totalMeasuredAreaMu) : null

  const summaryId = allocId(data, 'SUM')
  const summary: YieldSummary = {
    id: summaryId,
    period: input.period ?? data.period,
    confirmedAt: at,
    confirmedBy: input.confirmedBy ?? data.phone.operator,
    deviceId: input.deviceId ?? data.phone.deviceId,
    lines,
    pendingNotes,
    totalHarvestKg,
    totalMeasuredAreaMu,
    weightedYieldPerMuKg,
    zeroQuadratIds: lines.filter((l) => l.zeroConfirmed).map((l) => l.quadratId),
    lateDeliveries: deliveries,
    status: '已确认',
  }
  data.summaries.push(summary)

  // 回写报告关联的汇总编号（若报告已关联缺报说明且尚未绑定）
  for (const report of data.reports) {
    if (report.linkedNoteIds.length > 0 && !report.summaryId) report.summaryId = summary.id
  }

  addEvent(
    data,
    '测产汇总确认',
    `确认测产汇总 ${summary.id}（${summary.period}）：纳入样方 ${lines.filter((l) => l.included).length} 个，其中零产 ${summary.zeroQuadratIds.length} 个；待报缺报 ${pendingNotes.length} 个；实收合计 ${totalHarvestKg} 公斤；同机补发迟到复称 ${deliveries.length} 笔`,
    { at, actor: summary.confirmedBy, deviceId: summary.deviceId },
  )

  const attribution = checkLateAttribution(data)
  return {
    ok: true,
    message: `测产汇总 ${summary.id} 已确认${deliveries.length ? `，并同机补发 ${deliveries.length} 笔迟到有效复称` : ''}`,
    value: { summary, deliveries, attribution },
  }
}

export const confirmYieldSummary = confirmSummary
export const confirmHarvestSummary = confirmSummary
export function latestSummary(data: ReconciliationData): YieldSummary | null {
  return data.summaries.length ? data.summaries[data.summaries.length - 1] : null
}

// ---------------------------------------------------------------------------
// 总结报告关联缺报说明 → 决定开放哪笔复核
// ---------------------------------------------------------------------------

export interface AddReportLinkInput {
  code: string
  title: string
  period: string
  status?: string
  sourceModule?: string
  sourceRowId?: number
  at?: string
}

export function addReportLink(data: ReconciliationData, input: AddReportLinkInput): HQResult<HarvestReportLink> {
  const code = input.code.trim()
  const title = input.title.trim()
  if (!code || !title) return { ok: false, message: '关联总结报告需要报告编号与标题' }
  const existing = data.reports.find((r) => r.code === code)
  if (existing) return { ok: true, message: `报告 ${code} 已在核认工作台关联`, value: existing }
  const at = input.at ?? formatStamp()
  const report: HarvestReportLink = {
    id: allocId(data, 'RPT'),
    code,
    title,
    period: input.period.trim() || data.period,
    status: input.status ?? '草稿',
    sourceModule: input.sourceModule ?? 'report',
    sourceRowId: input.sourceRowId,
    linkedNoteIds: [],
    openedReviewId: null,
    summaryId: latestSummary(data)?.id ?? null,
    createdAt: at,
  }
  data.reports.push(report)
  addEvent(data, '报告关联', `总结报告 ${code}《${title}》接入样方核认`, { at })
  return { ok: true, message: `总结报告 ${code} 已关联`, value: report }
}

export function reviewKindForReason(reason: MissingReason): ReviewKind {
  switch (reason) {
    case '水淹绝收':
      return '零实收复核'
    case '面积缺失':
      return '面积核实复核'
    case '漏报':
    case '尚未过磅':
    case '未上报':
      return '补磅复核'
    default:
      return '补磅复核'
  }
}

export interface LinkNotesResult {
  report: HarvestReportLink
  reviews: ReviewCase[]
  addedNoteIds: string[]
}

/**
 * 总结报告关联一笔或多笔实收缺报说明，并按缺报原因生成复核候选。
 * 报告随后通过 openReview 决定开放哪一笔复核。
 */
export function linkMissingNotes(
  data: ReconciliationData,
  reportId: string,
  noteIds: string[],
  input: { at?: string; actor?: string } = {},
): HQResult<LinkNotesResult> {
  const report = data.reports.find((r) => r.id === reportId || r.code === reportId)
  if (!report) return { ok: false, message: `没有找到总结报告 ${reportId}` }
  const at = input.at ?? formatStamp()
  const createdReviews: ReviewCase[] = []
  const addedNoteIds: string[] = []

  for (const noteId of noteIds) {
    const found = data.quadrats
      .flatMap((q) => q.missingNotes.map((n) => ({ note: n, quadrat: q })))
      .find((entry) => entry.note.id === noteId)
    if (!found) return { ok: false, message: `没有找到实收缺报说明 ${noteId}` }
    const { note, quadrat } = found
    if (report.linkedNoteIds.includes(note.id)) continue
    report.linkedNoteIds.push(note.id)
    note.reportId = report.id
    addedNoteIds.push(note.id)

    const kind = reviewKindForReason(note.reason)
    const review: ReviewCase = {
      id: allocId(data, 'REV'),
      kind,
      quadratId: quadrat.info.id,
      title: `${kind}：${quadrat.info.code}（${note.reason}）`,
      detail: `报告 ${report.code} 关联实收缺报说明 ${note.id} 后开放${kind}。说明：${note.explanation}`,
      sourceNoteId: note.id,
      status: '待开放',
      createdAt: at,
    }
    data.reviews.push(review)
    note.reviewId = review.id
    createdReviews.push(review)
  }

  if (addedNoteIds.length) {
    addEvent(
      data,
      '报告关联缺报说明',
      `总结报告 ${report.code} 关联实收缺报说明 ${addedNoteIds.join('、')}，生成复核候选 ${createdReviews.map((r) => r.id).join('、')}，待决定开放哪笔复核`,
      { at, actor: input.actor },
    )
  }
  return {
    ok: true,
    message: addedNoteIds.length
      ? `报告 ${report.code} 已关联 ${addedNoteIds.length} 笔缺报说明，生成 ${createdReviews.length} 笔复核候选`
      : `报告 ${report.code} 已关联所选说明（无新增）`,
    value: { report, reviews: createdReviews, addedNoteIds },
  }
}

export const associateMissingReports = linkMissingNotes

/** 报告决定开放某一笔复核 */
export function openReview(
  data: ReconciliationData,
  reviewId: string,
  input: { by?: string; at?: string } = {},
): HQResult<ReviewCase> {
  const review = data.reviews.find((r) => r.id === reviewId)
  if (!review) return { ok: false, message: `没有找到复核 ${reviewId}` }
  if (review.status === '已办结') return { ok: false, message: `复核 ${reviewId} 已办结，无需重复开放` }
  const at = input.at ?? formatStamp()
  review.status = '已开放'
  review.openedAt = at
  review.openedBy = input.by ?? data.phone.operator

  // 报告的「当前决定开放的复核」指向这一笔
  for (const report of data.reports) {
    if (report.linkedNoteIds.some((noteId) => {
      const note = data.quadrats.flatMap((q) => q.missingNotes).find((n) => n.id === noteId)
      return note?.reviewId === review.id || review.sourceNoteId === noteId
    })) {
      report.openedReviewId = review.id
    }
  }
  if (review.sourceNoteId) {
    const note = data.quadrats.flatMap((q) => q.missingNotes).find((n) => n.id === review.sourceNoteId)
    if (note) note.reviewId = review.id
  }
  addEvent(data, '开放复核', `总结报告决定开放复核 ${review.id}（${review.kind}，样方 ${review.quadratId}）`, {
    at,
    quadratId: review.quadratId,
    actor: review.openedBy,
  })
  return { ok: true, message: `复核 ${review.id}（${review.kind}）已开放`, value: review }
}

export const decideReview = openReview

export function completeReview(
  data: ReconciliationData,
  reviewId: string,
  input: { resolution?: string; by?: string; at?: string } = {},
): HQResult<ReviewCase> {
  const review = data.reviews.find((r) => r.id === reviewId)
  if (!review) return { ok: false, message: `没有找到复核 ${reviewId}` }
  const at = input.at ?? formatStamp()
  review.status = '已办结'
  review.resolvedAt = at
  review.resolution = input.resolution?.trim() || '复核完成：零实收证据与迟到称重归属已核对一致'
  addEvent(data, '复核办结', `复核 ${review.id} 办结：${review.resolution}`, {
    at,
    quadratId: review.quadratId,
    actor: input.by ?? data.phone.operator,
  })
  return { ok: true, message: `复核 ${review.id} 已办结`, value: review }
}

/** 为一笔迟到复称显式建立「迟到称重归属核对」复核（可由报告开放） */
export function createAttributionReview(
  data: ReconciliationData,
  recordId: string,
  input: { at?: string; actor?: string } = {},
): HQResult<ReviewCase> {
  const check = checkLateAttribution(data, recordId)[0]
  if (!check) return { ok: false, message: `没有找到迟到复称 ${recordId} 的补发工单` }
  const existing = data.reviews.find((r) => r.sourceWeighingId === check.recordId && r.kind === '迟到称重归属核对')
  if (existing) return { ok: true, message: `归属核对复核 ${existing.id} 已存在`, value: existing }
  const at = input.at ?? formatStamp()
  const review: ReviewCase = {
    id: allocId(data, 'REV'),
    kind: '迟到称重归属核对',
    quadratId: check.quadratId,
    title: `迟到称重归属核对：${check.recordId} → ${check.code}`,
    detail: check.message,
    sourceWeighingId: check.recordId,
    status: '待开放',
    createdAt: at,
  }
  data.reviews.push(review)
  addEvent(data, '归属核对复核', `为迟到复称 ${check.recordId} 创建归属核对复核 ${review.id}`, {
    at,
    quadratId: check.quadratId,
    actor: input.actor,
  })
  return { ok: true, message: `已创建迟到称重归属核对复核 ${review.id}`, value: review }
}

// ---------------------------------------------------------------------------
// 报告结论：取数依据 + 零实收核对 + 迟到称重归属 + 下一次复核事项
// ---------------------------------------------------------------------------

export function buildReportPacket(data: ReconciliationData, reportId: string): ReportPacket | null {
  const report = data.reports.find((r) => r.id === reportId || r.code === reportId)
  if (!report) return null
  const summary = latestSummary(data)
  const checks = checkLateAttribution(data)

  // 取数依据：报告关联缺报说明所涉样方的完整依据链 + 汇总快照
  const basisMap = new Map<string, BasisRef>()
  const involvedQuadratIds = new Set<string>()
  for (const noteId of report.linkedNoteIds) {
    for (const q of data.quadrats) {
      if (q.missingNotes.some((n) => n.id === noteId)) involvedQuadratIds.add(q.info.id)
    }
  }
  // 报告办理汇总后，把本次汇总全部样方依据都纳入取数说明
  if (summary) summary.lines.forEach((line) => involvedQuadratIds.add(line.quadratId))

  for (const q of data.quadrats) {
    if (!involvedQuadratIds.has(q.info.id)) continue
    const view = buildQuadratView(q)
    for (const ref of view.basisRefs) basisMap.set(`${ref.kind}:${ref.id}`, ref)
  }
  if (summary) {
    basisMap.set('汇总:' + summary.id, {
      kind: '汇总',
      id: summary.id,
      label: `测产汇总 ${summary.id} · 确认于 ${summary.confirmedAt} · 办理手机 ${summary.deviceId}`,
      detail: `实收合计 ${summary.totalHarvestKg} 公斤；加权亩产 ${summary.weightedYieldPerMuKg ?? '不可计算（有样方缺面积）'} 公斤/亩`,
    })
  }
  const dataBasis = [...basisMap.values()]
  const basisText = dataBasis.map((ref) => {
    const detail = ref.detail ? `（${ref.detail}）` : ''
    return `[${ref.kind}] ${ref.label}${detail}`
  })

  // 零实收核对
  const zeroChecks = data.quadrats
    .filter((q) => q.zeroVerification || q.info.zeroRegisteredAt || q.weighings.some((w) => w.netWeightKg === 0))
    .map((q) => {
      const view = buildQuadratView(q)
      return {
        quadratId: q.info.id,
        code: q.info.code,
        verified: Boolean(q.zeroVerification),
        basis: q.zeroVerification?.basis ?? '未核认',
        evidenceIds: q.zeroVerification?.evidenceIds ?? view.zeroEvidence.evidenceIds,
        message: q.zeroVerification
          ? `零实收已核认：${q.zeroVerification.basis}，证据 ${q.zeroVerification.evidenceIds.join('、')}`
          : `零实收尚未核认：${view.zeroEvidence.message}`,
      }
    })

  // 缺报办理情况
  const missingHandling = report.linkedNoteIds.map((noteId) => {
    const entry = data.quadrats.flatMap((q) => q.missingNotes.map((n) => ({ note: n, quadrat: q }))).find((e) => e.note.id === noteId)
    const review = entry?.note.reviewId ? data.reviews.find((r) => r.id === entry.note.reviewId) : undefined
    return {
      noteId,
      quadratId: entry?.quadrat.info.id ?? '',
      code: entry?.quadrat.info.code ?? '',
      reason: entry?.note.reason ?? ('其他' as MissingReason),
      explanation: entry?.note.explanation ?? '',
      reportLinked: true,
      reviewId: review?.id ?? entry?.note.reviewId ?? null,
      reviewStatus: review?.status,
    }
  })

  // 下一次复核事项
  const nextReviewItems: ReportPacket['nextReviewItems'] = []
  for (const review of data.reviews) {
    if (review.status === '已办结') continue
    if (report.linkedNoteIds.length && !report.linkedNoteIds.some((noteId) => {
      const note = data.quadrats.flatMap((q) => q.missingNotes).find((n) => n.id === noteId)
      return note?.reviewId === review.id || review.sourceNoteId === noteId
    }) && review.kind !== '迟到称重归属核对') {
      continue
    }
    const q = getQuadratCase(data, review.quadratId)
    nextReviewItems.push({
      reviewId: review.id,
      kind: review.kind,
      quadratId: review.quadratId,
      code: q?.info.code ?? review.quadratId,
      action: `${review.status === '已开放' ? '继续办理' : '待报告决定开放'}：${review.title}`,
    })
  }
  for (const view of listQuadratViews(data)) {
    if (view.status === '待报' && !nextReviewItems.some((item) => item.quadratId === view.quadratId && item.kind === '补磅复核')) {
      nextReviewItems.push({
        kind: '补磅事项',
        quadratId: view.quadratId,
        code: view.code,
        action: `安排 ${view.code} 过磅补测并回填称重单（当前待报原因：${view.latestMissingNote?.reason ?? '尚未过磅'}）`,
      })
    }
    if (view.areaMissing) {
      nextReviewItems.push({
        kind: '面积补录',
        quadratId: view.quadratId,
        code: view.code,
        action: `补录 ${view.code} 样方面积后重新计算亩产（现有称重单 ${view.effectiveWeighing?.id ?? '无'}，不得按零面积求亩产）`,
      })
    }
  }
  // 汇总之后又出现的新复称：提示下次汇总重新取数
  if (summary) {
    for (const line of summary.lines) {
      const q = getQuadratCase(data, line.quadratId)
      if (!q) continue
      const current = effectiveWeighing(q)
      if (current && current.id !== line.effectiveWeighingId) {
        nextReviewItems.push({
          kind: '汇总后复称',
          quadratId: line.quadratId,
          code: line.code,
          action: `已确认汇总 ${summary.id} 之后样方 ${line.code} 新增有效复称 ${current.id}（当前 ${current.netWeightKg} 公斤），下次汇总需按新来源重新取数`,
        })
      }
    }
  }
  for (const check of checks) {
    if (!check.ok) {
      nextReviewItems.push({
        kind: '迟到称重归属核对',
        quadratId: check.quadratId,
        code: check.code,
        action: `核对迟到称重 ${check.recordId} 归属异常：${check.message}`,
      })
    }
  }

  // 可直接写入报告的叙述段落
  const narrative: string[] = []
  narrative.push(
    `《${report.title}》（${report.period}，报告编号 ${report.code}）已关联 ${report.linkedNoteIds.length} 笔实收缺报说明，并基于样方核认结果办理测产汇总${summary ? ` ${summary.id}` : '（尚未确认汇总）'}。`,
  )
  if (summary) {
    narrative.push(
      `本次汇总取数：纳入样方 ${summary.lines.filter((l) => l.included).length} 个，其中零实收 ${summary.zeroQuadratIds.length} 个；待报缺报 ${summary.pendingNotes.length} 个；实收净重合计 ${summary.totalHarvestKg} 公斤；` +
        (summary.weightedYieldPerMuKg === null
          ? '因存在缺面积样方，加权亩产暂不可计算，已逐样方标注原因。'
          : `按有效面积加权亩产 ${summary.weightedYieldPerMuKg} 公斤/亩。`),
    )
  }
  for (const z of zeroChecks) {
    narrative.push(`零实收核对：${z.code} —— ${z.message}。`)
  }
  if (checks.length) {
    narrative.push(
      '迟到称重归属：' + checks.map((c) => `${c.recordId} 归属 ${c.code}（${c.ok ? '与同一手机 ' + c.currentPhoneDeviceId + ' 一致' : c.message}）`).join('；') + '。',
    )
  }
  for (const m of missingHandling) {
    narrative.push(`缺报办理：${m.code} 的实收缺报说明 ${m.noteId}（${m.reason}）已关联本报告${m.reviewId ? `，复核 ${m.reviewId}（${m.reviewStatus ?? '待开放'}）` : ''}。`)
  }
  if (nextReviewItems.length) {
    narrative.push('下一次复核事项：' + nextReviewItems.map((item) => item.action).join('；') + '。')
  }
  narrative.push(`取数依据共 ${dataBasis.length} 条，全部保留称重单、复称旧值快照、现场说明与缺报说明来源，旧测值无记录消失。`)

  return { report, summary, dataBasis, basisText, zeroChecks, lateAttribution: checks, missingHandling, nextReviewItems, narrative }
}

export const buildHarvestReportPacket = buildReportPacket
