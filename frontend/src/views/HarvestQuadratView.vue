<template>
  <section class="hq-page" data-module="harvest-quadrat">
    <header class="hq-head">
      <div class="hq-head-text">
        <p class="hq-kicker">收割测产 · 手机样方核认</p>
        <h2>样方核认与测产汇总</h2>
        <p class="hq-desc">
          零实收须凭<strong>已确认的称重</strong>或<strong>现场说明</strong>核认；尚未过磅的样方显示「待报」并登记实收缺报说明；
          有效复称完整保留旧称重与新结果来源；确认汇总时同一手机补发迟到复称；报告据此给出取数依据与下一次复核事项。
        </p>
      </div>
      <div class="hq-phone" data-testid="phone-badge">
        <span class="hq-phone-label">本机测产手机</span>
        <strong data-testid="phone-device">{{ data.phone.deviceId }}</strong>
        <small>{{ data.phone.label }} · 办理人 {{ data.phone.operator }}</small>
      </div>
    </header>

    <div class="hq-stat-grid" data-testid="hq-stats">
      <article class="hq-stat"><span>样方总数</span><strong>{{ stats.total }}</strong></article>
      <article class="hq-stat hq-stat-zero"><span>零产已核认</span><strong data-testid="stat-zero">{{ stats.zero }}</strong></article>
      <article class="hq-stat hq-stat-wait"><span>待报（缺称重）</span><strong data-testid="stat-pending">{{ stats.pending }}</strong></article>
      <article class="hq-stat hq-stat-weigh"><span>已过磅</span><strong>{{ stats.weighed }}</strong></article>
      <article class="hq-stat"><span>汇总份数</span><strong data-testid="stat-summaries">{{ stats.summaries }}</strong></article>
      <article class="hq-stat hq-stat-review"><span>开放复核</span><strong data-testid="stat-reviews">{{ stats.openReviews }}</strong></article>
    </div>

    <p v-if="notice" class="hq-notice" :class="notice.ok ? 'ok' : 'error'" role="status" data-testid="action-message">
      {{ notice.text }}
    </p>

    <!-- ============ 测产汇总 ============ -->
    <section class="hq-card hq-summary-card" aria-labelledby="hq-summary-title">
      <div class="hq-card-head">
        <div>
          <h3 id="hq-summary-title">测产汇总</h3>
          <p class="hq-card-sub">周期：{{ data.period }} ｜ 已确认汇总 {{ data.summaries.length }} 份</p>
        </div>
        <button class="btn primary hq-big-btn" data-testid="open-confirm-summary" type="button" @click="openConfirm">
          办理测产汇总
        </button>
      </div>

      <div v-if="latestSummary" class="hq-summary-result" data-testid="latest-summary">
        <div class="hq-summary-meta">
          <span>汇总单号 <b data-testid="summary-id">{{ latestSummary.id }}</b></span>
          <span>确认时间 {{ latestSummary.confirmedAt }}</span>
          <span>办理手机 {{ latestSummary.deviceId }} / {{ latestSummary.confirmedBy }}</span>
        </div>
        <div class="hq-table-scroll">
          <table class="hq-table" data-testid="summary-lines">
            <thead>
              <tr><th>样方</th><th>核认状态</th><th>面积(亩)</th><th>有效称重</th><th>实收(公斤)</th><th>亩产(公斤/亩)</th><th>汇总处理</th></tr>
            </thead>
            <tbody>
              <tr v-for="line in latestSummary.lines" :key="line.quadratId" :data-testid="`summary-line-${line.quadratId}`">
                <td>{{ line.code }}</td>
                <td><span class="tag" :class="statusClass(line.status)">{{ line.status }}</span></td>
                <td :class="{ 'hq-warn-text': line.areaMissing }">{{ line.areaMu === null ? '缺失' : line.areaMu }}</td>
                <td>{{ line.effectiveWeighingId ?? '—' }}</td>
                <td>{{ line.netWeightKg === null ? '—' : line.netWeightKg }}</td>
                <td :class="{ 'hq-warn-text': line.yieldPerMuKg === null }">
                  {{ line.yieldPerMuKg === null ? (line.areaMissing ? '不计算（缺面积）' : '待报') : line.yieldPerMuKg }}
                </td>
                <td>
                  <span v-if="line.included" class="tag tag-ok">纳入汇总</span>
                  <span v-else class="tag tag-warn">待报挂账</span>
                  <div v-if="line.exclusionReason" class="hq-line-reason">{{ line.exclusionReason }}</div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="hq-totals" data-testid="summary-totals">
          <span>实收净重合计：<b>{{ latestSummary.totalHarvestKg }} 公斤</b></span>
          <span>零实收样方：<b>{{ latestSummary.zeroQuadratIds.length }}</b> 个</span>
          <span>待报缺报：<b>{{ latestSummary.pendingNotes.length }}</b> 笔</span>
          <span>加权亩产：<b>{{ latestSummary.weightedYieldPerMuKg === null ? '不可计算（缺面积）' : latestSummary.weightedYieldPerMuKg + ' 公斤/亩' }}</b></span>
        </div>
        <div v-if="latestSummary.lateDeliveries.length" class="hq-late-box" data-testid="late-deliveries">
          <p><strong>确认汇总时同机补发的迟到有效复称：</strong></p>
          <ul>
            <li v-for="d in latestSummary.lateDeliveries" :key="d.ticketId">
              工单 {{ d.ticketId }} → 复称单 <b>{{ d.recordId }}</b>，归属 {{ d.code }}，手机 {{ d.deviceId }}，补发时间 {{ d.at }}
            </li>
          </ul>
        </div>
        <div class="hq-card-actions">
          <button class="btn" data-testid="build-packet-from-summary" type="button" @click="openPacket">生成报告取数依据与下次复核</button>
        </div>
      </div>
      <p v-else class="hq-hint">
        尚未办理汇总。确认前请先完成零实收核认与缺报说明登记；确认时本机若有待补发的迟到复称，会在同一测产详情页自动补发进称重链。
      </p>
    </section>

    <!-- ============ 样方核认卡片 ============ -->
    <section class="hq-q-list" aria-label="样方核认列表">
      <article
        v-for="view in views"
        :key="view.quadratId"
        class="hq-card hq-quadrat"
        :data-testid="`quadrat-card-${view.quadratId}`"
        :data-status="view.status"
      >
        <header class="hq-q-head">
          <div class="hq-q-title">
            <h3>
              <span data-testid="quadrat-code">{{ view.code }}</span>
              <span v-if="view.flooded" class="tag tag-flood">水淹</span>
              <span v-if="view.zeroRegisteredAt" class="tag tag-zero-reg">已先登记零产</span>
            </h3>
            <p>{{ view.plotCode }}<template v-if="view.name"> · {{ view.name }}</template><template v-if="view.crop"> · {{ view.crop }}</template></p>
          </div>
          <span class="badge" :class="statusClass(view.status)" :data-testid="`quadrat-status-${view.quadratId}`">{{ view.status }}</span>
        </header>

        <p class="hq-reason" :data-testid="`quadrat-reason-${view.quadratId}`">{{ view.reason }}</p>

        <div class="hq-meta-row">
          <span>样方面积：<b :class="{ 'hq-warn-text': view.areaMissing }" :data-testid="`quadrat-area-${view.quadratId}`">
            {{ view.areaMissing ? '缺失（不能按零面积求亩产）' : `${view.areaMu} 亩` }}
          </b></span>
          <span>折算亩产：<b :class="{ 'hq-warn-text': view.yieldPerMuKg === null }" :data-testid="`quadrat-yield-${view.quadratId}`">
            {{ view.yieldPerMuKg === null ? '不可计算' : `${view.yieldPerMuKg} 公斤/亩` }}
          </b></span>
          <span v-if="view.zeroVerification">零实收依据：<b>{{ view.zeroVerification.basis }}</b></span>
        </div>

        <!-- 称重链 -->
        <div class="hq-chain" :data-testid="`weighing-chain-${view.quadratId}`">
          <div class="hq-chain-title">称重单 / 复称来源链（旧测值与来源保留，不消失）</div>
          <ol v-if="view.weighingChain.length" class="hq-w-list">
            <li
              v-for="w in view.weighingChain"
              :key="w.id"
              class="hq-w-item"
              :class="{ 'is-superseded': w.status === '已被替代', 'is-void': w.status === '已作废' }"
              :data-testid="`weighing-${w.id}`"
            >
              <div class="hq-w-line">
                <strong class="hq-w-id">{{ w.id }}</strong>
                <span class="tag">{{ w.kind }}</span>
                <span class="tag" :class="w.status === '有效' ? 'tag-ok' : 'tag-muted'">{{ w.status }}</span>
                <span class="hq-weight">{{ w.netWeightKg }} 公斤</span>
                <span v-if="!w.confirmed" class="tag tag-warn">未确认</span>
                <span v-if="w.kind === '迟到复称'" class="tag tag-late">同机迟到补发</span>
              </div>
              <div class="hq-w-source">
                来源：{{ w.source.channel }} · 设备 {{ w.source.deviceId }} · {{ w.source.operator }} · {{ w.source.at }}
                <template v-if="w.scaleId"> · 秤具 {{ w.scaleId }}</template>
              </div>
              <div v-if="w.previous" class="hq-prev" data-testid="previous-snapshot">
                旧测值快照：{{ w.previous.id }}（{{ w.previous.kind }}，{{ w.previous.netWeightKg }} 公斤，
                来源 {{ w.previous.source.channel }} / {{ w.previous.source.deviceId }} / {{ w.previous.source.operator }}）
                → 由本单 {{ w.id }} 替代，旧单记录保留
              </div>
              <div v-if="w.reason" class="hq-w-reason">事由：{{ w.reason }}</div>
            </li>
          </ol>
          <p v-else class="hq-empty-inline" data-testid="no-weighing">没有称重单：未上报样方没有称重资料。</p>
        </div>

        <!-- 现场说明 -->
        <div v-if="caseOf(view.quadratId).statements.length" class="hq-evidence">
          <div class="hq-chain-title">现场说明</div>
          <ul class="hq-note-list">
            <li v-for="s in caseOf(view.quadratId).statements" :key="s.id" :data-testid="`statement-${s.id}`">
              <div><strong>{{ s.id }}</strong> · {{ s.claim }} · {{ s.author }} · {{ s.at }}
                <span class="tag" :class="s.confirmed ? 'tag-ok' : 'tag-warn'">{{ s.confirmed ? `已确认（${s.confirmedBy}）` : '待确认' }}</span>
              </div>
              <p>{{ s.content }}</p>
            </li>
          </ul>
        </div>

        <!-- 实收缺报说明 -->
        <div v-if="caseOf(view.quadratId).missingNotes.length" class="hq-evidence">
          <div class="hq-chain-title">实收缺报说明</div>
          <ul class="hq-note-list">
            <li v-for="n in caseOf(view.quadratId).missingNotes" :key="n.id" :data-testid="`missing-note-${n.id}`">
              <div><strong>{{ n.id }}</strong> · <span class="tag tag-warn">{{ n.reason }}</span> · {{ n.reporter }} · {{ n.at }}
                <span class="tag" :class="n.accepted ? 'tag-ok' : 'tag-muted'">{{ n.accepted ? `已受理（${n.acceptedBy}）` : '待受理' }}</span>
                <span v-if="n.reviewId" class="tag tag-late">复核 {{ n.reviewId }}</span>
              </div>
              <p>{{ n.explanation }}</p>
            </li>
          </ul>
        </div>

        <div class="hq-actions">
          <button class="btn primary" :data-testid="`verify-zero-${view.quadratId}`" type="button" @click="openZero(view)">核认零实收</button>
          <button class="btn" :data-testid="`note-${view.quadratId}`" type="button" @click="openNote(view)">登记实收缺报说明</button>
          <button class="btn" :data-testid="`weigh-${view.quadratId}`" type="button" @click="openWeigh(view)">登记过磅称重</button>
          <button class="btn" :data-testid="`reweigh-${view.quadratId}`" type="button" :disabled="!view.effectiveWeighing" @click="openReweigh(view)">
            补有效复称
          </button>
          <button class="btn ghost" :data-testid="`detail-${view.quadratId}`" type="button" @click="openDetail(view)">详情与归属</button>
        </div>
        <p v-if="!view.effectiveWeighing" class="hq-action-hint">该样方尚无旧称重单，不能直接复称；请先登记过磅称重或先登记缺报说明保持待报。</p>
      </article>
    </section>

    <!-- ============ 总结报告关联与复核 ============ -->
    <section class="hq-card hq-report-card" aria-labelledby="hq-report-title">
      <div class="hq-card-head">
        <div>
          <h3 id="hq-report-title">总结报告关联实收缺报说明 · 开放复核</h3>
          <p class="hq-card-sub">报告人员把缺报说明关联到总结报告后，按缺报原因生成复核候选，并决定开放哪一笔复核。</p>
        </div>
        <button class="btn" data-testid="open-link-report" type="button" @click="openLinkReport">关联报告模块中的总结报告</button>
      </div>

      <label class="hq-field hq-report-select">
        <span>当前总结报告</span>
        <select v-model="selectedReportId" data-testid="report-select">
          <option v-for="r in data.reports" :key="r.id" :value="r.id">{{ r.code }} · {{ r.title }}（{{ r.status }}）</option>
        </select>
      </label>

      <div v-if="selectedReport" class="hq-link-area">
        <p class="hq-link-count">已关联缺报说明 <b data-testid="linked-count">{{ selectedReport.linkedNoteIds.length }}</b> 笔；报告决定开放的复核：
          <b data-testid="report-opened-review">{{ selectedReport.openedReviewId ?? '尚未决定' }}</b>
        </p>

        <div class="hq-note-picker" data-testid="note-picker">
          <label v-for="entry in allNotes" :key="entry.note.id" class="hq-check-row" :class="{ linked: selectedReport.linkedNoteIds.includes(entry.note.id) }">
            <input
              type="checkbox"
              :value="entry.note.id"
              :checked="selectedReport.linkedNoteIds.includes(entry.note.id) || selectedNoteIds.includes(entry.note.id)"
              :disabled="selectedReport.linkedNoteIds.includes(entry.note.id)"
              :data-testid="`pick-note-${entry.note.id}`"
              @change="onNoteToggle(entry.note.id, $event)"
            />
            <span>
              <strong>{{ entry.note.id }}</strong> · {{ entry.code }} · <span class="tag tag-warn">{{ entry.note.reason }}</span>
              <small>{{ entry.note.explanation }}</small>
            </span>
          </label>
          <p v-if="!allNotes.length" class="hq-empty-inline">还没有实收缺报说明，请先在上方样方卡片登记。</p>
        </div>

        <div class="hq-card-actions">
          <button class="btn primary" data-testid="link-notes" type="button" :disabled="!selectedNoteIds.length" @click="submitLinkNotes">
            关联所选缺报说明并生成复核
          </button>
          <button class="btn" data-testid="build-packet" type="button" @click="openPacket">生成报告取数依据及下次复核事项</button>
        </div>
      </div>

      <div v-if="data.reviews.length" class="hq-reviews" data-testid="review-list">
        <h4>复核案件</h4>
        <article v-for="review in data.reviews" :key="review.id" class="hq-review" :data-testid="`review-${review.id}`" :data-status="review.status">
          <div class="hq-review-head">
            <strong>{{ review.id }}</strong>
            <span class="tag">{{ review.kind }}</span>
            <span class="tag" :class="review.status === '已办结' ? 'tag-ok' : review.status === '已开放' ? 'tag-late' : 'tag-muted'">{{ review.status }}</span>
            <span class="hq-review-q">{{ codeOf(review.quadratId) }}</span>
          </div>
          <p>{{ review.title }}</p>
          <p class="hq-review-detail">{{ review.detail }}</p>
          <p v-if="review.resolution" class="hq-review-resolution">办结结论：{{ review.resolution }}（{{ review.resolvedAt }}）</p>
          <div class="hq-card-actions">
            <button
              v-if="review.status === '待开放'"
              class="btn primary"
              :data-testid="`open-review-${review.id}`"
              type="button"
              @click="actOpenReview(review.id)"
            >开放这笔复核</button>
            <button
              v-if="review.status === '已开放'"
              class="btn"
              :data-testid="`complete-review-${review.id}`"
              type="button"
              @click="actCompleteReview(review.id)"
            >办结并核对归属</button>
          </div>
        </article>
      </div>
    </section>

    <!-- ============ 审计流水 ============ -->
    <section class="hq-card hq-events-card">
      <div class="hq-card-head">
        <div><h3>办理流水（审计轨迹）</h3><p class="hq-card-sub">所有核认、说明、称重、复称、补发、汇总、关联与复核动作均留痕。</p></div>
        <button class="btn ghost" data-testid="reset-demo" type="button" @click="resetDemo">重置演示数据</button>
      </div>
      <ol class="hq-event-log" data-testid="event-log">
        <li v-for="event in reversedEvents" :key="event.id" :data-testid="`event-${event.id}`">
          <time>{{ event.at }}</time>
          <span class="hq-event-type">{{ event.type }}</span>
          <span>{{ event.message }}</span>
        </li>
      </ol>
    </section>

    <!-- ============ 通用动作弹窗 ============ -->
    <div v-if="modal" class="hq-modal-backdrop" data-testid="hq-modal-backdrop" @click.self="closeModal">
      <div class="hq-modal" role="dialog" aria-modal="true" :data-testid="`hq-modal-${modal}`">
        <!-- 核认零实收 -->
        <template v-if="modal === 'zero' && activeView">
          <h3>核认零实收 · {{ activeView.code }}</h3>
          <p class="hq-modal-reason">{{ activeView.reason }}</p>
          <div v-if="activeView.zeroEvidence.ok" class="hq-evidence-ok" data-testid="zero-evidence-ready">
            已有证据：{{ activeView.zeroEvidence.basis }}（{{ activeView.zeroEvidence.evidenceIds.join('、') }}）
          </div>
          <div v-else class="hq-evidence-bad">当前证据不足：{{ activeView.zeroEvidence.message }}</div>
          <label class="hq-field"><span>现场说明（如已有已确认零称重，可直接用证据核认）</span>
            <textarea v-model="form.content" rows="4" placeholder="例如：暴雨淹水后样方绝收，现场确认无实收稻谷……"></textarea>
          </label>
          <div class="hq-form-row">
            <label class="hq-field"><span>说明撰写人</span><input v-model="form.author" data-testid="zero-author" /></label>
            <label class="hq-check-inline"><input type="checkbox" v-model="checks.statementConfirmed" data-testid="zero-statement-confirmed" /> 现场说明已经确认</label>
          </div>
          <div class="hq-modal-actions">
            <button class="btn" type="button" @click="closeModal">取消</button>
            <button class="btn primary" data-testid="submit-zero-with-statement" type="button" @click="submitZero(true)">提交说明并核认</button>
            <button class="btn primary" data-testid="submit-zero-evidence" type="button" :disabled="!activeView.zeroEvidence.ok" @click="submitZero(false)">
              依据现有已确认证据核认
            </button>
          </div>
        </template>

        <!-- 登记缺报说明 -->
        <template v-else-if="modal === 'note' && activeView">
          <h3>登记实收缺报说明 · {{ activeView.code }}</h3>
          <p class="hq-modal-reason">没有称重资料的样方将显示「待报」并说明原因；报告人员凭本说明办理汇总。</p>
          <label class="hq-field"><span>缺报原因</span>
            <select v-model="form.reason" data-testid="note-reason">
              <option v-for="reason in MISSING_REASONS" :key="reason" :value="reason">{{ reason }}</option>
            </select>
          </label>
          <label class="hq-field"><span>缺报情况说明</span>
            <textarea v-model="form.explanation" rows="4" data-testid="note-explanation" placeholder="说明未过磅/未上报/水淹等具体情况、现场处置与后续安排"></textarea>
          </label>
          <label class="hq-field"><span>报告人</span><input v-model="form.reporter" data-testid="note-reporter" /></label>
          <div class="hq-modal-actions">
            <button class="btn" type="button" @click="closeModal">取消</button>
            <button class="btn primary" data-testid="submit-note" type="button" @click="submitNote">登记缺报说明</button>
          </div>
        </template>

        <!-- 登记过磅称重 -->
        <template v-else-if="modal === 'weigh' && activeView">
          <h3>登记过磅称重单 · {{ activeView.code }}</h3>
          <p class="hq-modal-reason">称重单是实收原始凭据；零收成就填写净重 0，并勾选已核对确认。</p>
          <div class="hq-form-row">
            <label class="hq-field"><span>实收净重（公斤）</span><input v-model="form.netWeightKg" inputmode="decimal" data-testid="weigh-weight" placeholder="例如 0 或 61.58" /></label>
            <label class="hq-field"><span>秤具编号</span><input v-model="form.scaleId" data-testid="weigh-scale" placeholder="例如 SCALE-01" /></label>
          </div>
          <div class="hq-form-row">
            <label class="hq-field"><span>过磅时间</span><input v-model="form.weighedAt" data-testid="weigh-at" /></label>
            <label class="hq-field"><span>过磅人</span><input v-model="form.operator" data-testid="weigh-operator" /></label>
          </div>
          <label class="hq-check-inline"><input type="checkbox" v-model="checks.confirmed" data-testid="weigh-confirmed" /> 已核对秤单并确认（零实收证据要求已确认）</label>
          <div class="hq-modal-actions">
            <button class="btn" type="button" @click="closeModal">取消</button>
            <button class="btn primary" data-testid="submit-weigh" type="button" @click="submitWeigh">开具称重单</button>
          </div>
        </template>

        <!-- 补有效复称 -->
        <template v-else-if="modal === 'reweigh' && activeView">
          <h3>补一笔有效复称 · {{ activeView.code }}</h3>
          <p class="hq-modal-reason">
            旧称重单 <b>{{ activeView.effectiveWeighing?.id }}</b>（{{ activeView.effectiveWeighing?.netWeightKg }} 公斤，
            来源 {{ activeView.effectiveWeighing?.source.deviceId }}）将被新复称替代但完整保留，新单留存旧测值快照。
          </p>
          <div class="hq-form-row">
            <label class="hq-field"><span>复称结果（公斤）</span><input v-model="form.netWeightKg" inputmode="decimal" data-testid="reweigh-weight" /></label>
            <label class="hq-field"><span>复称时间</span><input v-model="form.at" data-testid="reweigh-at" /></label>
          </div>
          <label class="hq-field"><span>复称人</span><input v-model="form.operator" data-testid="reweigh-operator" /></label>
          <label class="hq-field"><span>复称原因 / 来源说明</span><textarea v-model="form.reason" rows="3" data-testid="reweigh-reason" placeholder="例如：汇总前现场复核空秤，确认水淹样方零收"></textarea></label>
          <div class="hq-modal-actions">
            <button class="btn" type="button" @click="closeModal">取消</button>
            <button class="btn primary" data-testid="submit-reweigh" type="button" @click="submitReweigh">提交有效复称</button>
          </div>
        </template>

        <!-- 确认汇总 -->
        <template v-else-if="modal === 'confirm'">
          <h3>确认办理测产汇总</h3>
          <p class="hq-modal-reason">汇总将按当前最新有效称重链与核认结论生成快照；确认瞬间，本机待补发的迟到有效复称会自动补发。</p>
          <div v-if="preflight.blockers.length" class="hq-blockers" data-testid="confirm-blockers">
            <p v-for="blocker in preflight.blockers" :key="blocker">⛔ {{ blocker }}</p>
          </div>
          <div v-else class="hq-evidence-ok" data-testid="confirm-ready">✓ 零产样方均已核认，待报样方均已登记实收缺报说明。</div>
          <p class="hq-late-preview" data-testid="confirm-late-preview">
            将同机补发迟到有效复称 <b>{{ preflight.dueLateTickets.length }}</b> 笔：
            <span v-for="t in preflight.dueLateTickets" :key="t.id">{{ t.id }}（{{ t.quadratId }} / 手机 {{ t.deviceId }} / {{ t.netWeightKg }} 公斤） </span>
          </p>
          <div class="hq-modal-actions">
            <button class="btn" type="button" @click="closeModal">再检查一下</button>
            <button class="btn primary" data-testid="submit-confirm-summary" type="button" :disabled="preflight.blockers.length > 0" @click="submitConfirm">
              确认汇总并补发迟到复称
            </button>
          </div>
        </template>

        <!-- 关联报告模块报告 -->
        <template v-else-if="modal === 'linkReport'">
          <h3>关联总结报告</h3>
          <p class="hq-modal-reason">选择「总结报告」模块中已有的报告行，关联后即可把实收缺报说明挂到该报告并开放复核。</p>
          <label class="hq-field"><span>报告模块记录</span>
            <select v-model="selectedModuleReportId" data-testid="module-report-select">
              <option v-for="row in reportOptions" :key="String(row.id)" :value="String(row.id)">
                {{ row['登记编号'] }} · {{ row['报告周期'] }} · {{ String(row['status']) }}
              </option>
            </select>
          </label>
          <p v-if="!reportOptions.length" class="hq-evidence-bad">报告模块暂无数据。</p>
          <div class="hq-modal-actions">
            <button class="btn" type="button" @click="closeModal">取消</button>
            <button class="btn primary" data-testid="submit-link-report" type="button" @click="submitLinkReport">关联该报告</button>
          </div>
        </template>

        <!-- 详情与归属 -->
        <template v-else-if="modal === 'detail' && detailView">
          <h3>样方详情与归属 · {{ detailView.code }}</h3>
          <dl class="hq-detail-dl">
            <dt>地块</dt><dd>{{ detailView.plotCode }}<template v-if="detailView.name">（{{ detailView.name }}）</template></dd>
            <dt>作物</dt><dd>{{ detailView.crop ?? '—' }}</dd>
            <dt>面积</dt><dd>{{ detailView.areaMissing ? '缺失（禁止按零面积求亩产）' : `${detailView.areaMu} 亩` }}</dd>
            <dt>状态</dt><dd>{{ detailView.status }}：{{ detailView.reason }}</dd>
            <dt>当前有效称重</dt><dd>{{ detailView.effectiveWeighing ? `${detailView.effectiveWeighing.id}（${detailView.effectiveWeighing.netWeightKg} 公斤，${detailView.effectiveWeighing.source.deviceId}）` : '无' }}</dd>
            <dt>零实收核认</dt><dd>{{ detailView.zeroVerification ? `${detailView.zeroVerification.basis}（${detailView.zeroVerification.verifiedBy}，${detailView.zeroVerification.verifiedAt}）` : '未核认' }}</dd>
          </dl>
          <h4>本机迟到称重归属核对</h4>
          <ul class="hq-attribution" data-testid="detail-attribution">
            <li v-for="check in attributionFor(detailView.quadratId)" :key="check.recordId" :class="{ bad: !check.ok }">
              {{ check.message }}
            </li>
            <li v-if="!attributionFor(detailView.quadratId).length" class="hq-empty-inline">该样方暂无迟到复称补发记录。</li>
          </ul>
          <h4>样方相关流水</h4>
          <ol class="hq-event-log hq-event-log--modal">
            <li v-for="event in quadratEvents(detailView.quadratId)" :key="event.id">
              <time>{{ event.at }}</time><span class="hq-event-type">{{ event.type }}</span><span>{{ event.message }}</span>
            </li>
            <li v-if="!quadratEvents(detailView.quadratId).length" class="hq-empty-inline">暂无流水。</li>
          </ol>
          <div class="hq-modal-actions">
            <button class="btn primary" data-testid="close-detail" type="button" @click="closeModal">关闭</button>
          </div>
        </template>

        <!-- 报告结论 -->
        <template v-else-if="modal === 'packet' && packet">
          <h3>报告取数依据与下一次复核事项</h3>
          <p class="hq-modal-reason" data-testid="packet-report">{{ packet.report.code }} · {{ packet.report.title }}</p>
          <div class="hq-packet-narrative" data-testid="packet-narrative">
            <p v-for="(paragraph, index) in packet.narrative" :key="index">{{ paragraph }}</p>
          </div>

          <h4>取数依据（{{ packet.dataBasis.length }} 条，来源可溯）</h4>
          <ul class="hq-basis-list" data-testid="packet-basis">
            <li v-for="ref in packet.dataBasis" :key="`${ref.kind}-${ref.id}`">
              <span class="tag">{{ ref.kind }}</span>
              <strong>{{ ref.id }}</strong> {{ ref.label }}
            </li>
          </ul>

          <h4>零实收核对</h4>
          <ul class="hq-zero-checks" data-testid="packet-zero-checks">
            <li v-for="z in packet.zeroChecks" :key="z.quadratId" :class="{ bad: !z.verified }">{{ z.code }}：{{ z.message }}</li>
          </ul>

          <h4>迟到称重归属</h4>
          <ul class="hq-attribution" data-testid="packet-attribution">
            <li v-for="c in packet.lateAttribution" :key="c.recordId" :class="{ bad: !c.ok }">{{ c.message }}</li>
            <li v-if="!packet.lateAttribution.length" class="hq-empty-inline">本次汇总没有补发迟到复称。</li>
          </ul>

          <h4>缺报办理</h4>
          <ul class="hq-missing-handling" data-testid="packet-missing">
            <li v-for="m in packet.missingHandling" :key="m.noteId">{{ m.code }}：{{ m.noteId }}（{{ m.reason }}）— {{ m.reviewId ? `复核 ${m.reviewId} / ${m.reviewStatus ?? '待开放'}` : '尚未生成复核' }}</li>
            <li v-if="!packet.missingHandling.length" class="hq-empty-inline">报告尚未关联实收缺报说明。</li>
          </ul>

          <h4>下一次复核事项</h4>
          <ul class="hq-next-items" data-testid="packet-next">
            <li v-for="(item, index) in packet.nextReviewItems" :key="`${item.kind}-${item.quadratId}-${index}`">
              <span class="tag tag-late">{{ item.kind }}</span> {{ item.action }}
            </li>
            <li v-if="!packet.nextReviewItems.length" class="hq-empty-inline">暂无待办复核事项。</li>
          </ul>

          <div class="hq-modal-actions">
            <button class="btn primary" data-testid="close-packet" type="button" @click="closeModal">关闭</button>
          </div>
        </template>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import {
  addReportLinkFromModule,
  addReweigh as serviceAddReweigh,
  addMissingNote as serviceAddMissingNote,
  completeReview as serviceCompleteReview,
  confirmSummary as serviceConfirmSummary,
  getReportPacket,
  linkMissingNotes as serviceLinkMissingNotes,
  loadHarvestQuadratData,
  openReview as serviceOpenReview,
  registerWeighing as serviceRegisterWeighing,
  reportModuleOptions,
  resetHarvestQuadratData,
  verifyZero as serviceVerifyZero,
} from '@/api/harvest-quadrat-service'
import {
  MISSING_REASONS,
  buildQuadratView,
  checkLateAttribution,
  formatStamp,
  preflightSummary,
} from '@/domain/harvest-quadrat'
import type {
  AttributionCheck,
  MissingReason,
  QuadratView,
  ReconciliationData,
  ReportPacket,
} from '@/domain/harvest-quadrat'
import type { EntryRow } from '@/data/types'

type ModalKind = 'zero' | 'note' | 'weigh' | 'reweigh' | 'confirm' | 'linkReport' | 'detail' | 'packet' | null

const data = ref<ReconciliationData>(loadHarvestQuadratData())
const notice = ref<{ ok: boolean; text: string } | null>(null)
const modal = ref<ModalKind>(null)
const activeId = ref<string | null>(null)
const detailId = ref<string | null>(null)
const form = ref<Record<string, string>>({})
const checks = ref<Record<string, boolean>>({})
const selectedReportId = ref<string>(data.value.reports[0]?.id ?? '')
const selectedNoteIds = ref<string[]>([])
const selectedModuleReportId = ref<string>('')
const reportOptions = ref<EntryRow[]>([])
const packet = ref<ReportPacket | null>(null)

const views = computed<QuadratView[]>(() => data.value.quadrats.map(buildQuadratView))
const latestSummary = computed(() => data.value.summaries[data.value.summaries.length - 1] ?? null)
const selectedReport = computed(
  () => data.value.reports.find((report) => report.id === selectedReportId.value) ?? data.value.reports[0] ?? null,
)
const allNotes = computed(() =>
  data.value.quadrats.flatMap((quadrat) =>
    quadrat.missingNotes.map((note) => ({ note, code: quadrat.info.code, quadratId: quadrat.info.id })),
  ),
)
const preflight = computed(() => preflightSummary(data.value))
const reversedEvents = computed(() => [...data.value.events].reverse())
const detailView = computed<QuadratView | null>(
  () => views.value.find((view) => view.quadratId === detailId.value) ?? null,
)
const activeView = computed<QuadratView | null>(
  () => views.value.find((view) => view.quadratId === activeId.value) ?? null,
)
const stats = computed(() => ({
  total: data.value.quadrats.length,
  zero: views.value.filter((view) => view.status === '零产已核认').length,
  pending: views.value.filter((view) => view.status === '待报').length,
  weighed: views.value.filter((view) => view.status === '已过磅').length,
  summaries: data.value.summaries.length,
  openReviews: data.value.reviews.filter((review) => review.status !== '已办结').length,
}))

function caseOf(quadratId: string) {
  return data.value.quadrats.find((quadrat) => quadrat.info.id === quadratId) ?? {
    statements: [],
    missingNotes: [],
    weighings: [],
  }
}

function codeOf(quadratId: string): string {
  return data.value.quadrats.find((quadrat) => quadrat.info.id === quadratId)?.info.code ?? quadratId
}

function statusClass(status: QuadratView['status']): string {
  switch (status) {
    case '零产已核认':
      return 'badge-zero'
    case '零产待核认':
      return 'badge-pending-zero'
    case '待报':
      return 'badge-wait'
    case '已过磅':
      return 'badge-weighed'
    default:
      return ''
  }
}

function showNotice(ok: boolean, text: string): void {
  notice.value = { ok, text }
}

function reload(): void {
  data.value = loadHarvestQuadratData()
  if (!selectedReportId.value && data.value.reports[0]) selectedReportId.value = data.value.reports[0].id
  reportOptions.value = reportModuleOptions()
}

function closeModal(): void {
  modal.value = null
  activeId.value = null
  detailId.value = null
}

function openZero(view: QuadratView): void {
  activeId.value = view.quadratId
  form.value = { content: '', author: data.value.phone.operator }
  checks.value = { statementConfirmed: true }
  modal.value = 'zero'
}

function openNote(view: QuadratView): void {
  activeId.value = view.quadratId
  form.value = {
    reason: view.effectiveWeighing ? '其他' : '尚未过磅',
    explanation: '',
    reporter: data.value.phone.operator,
  }
  checks.value = {}
  modal.value = 'note'
}

function openWeigh(view: QuadratView): void {
  activeId.value = view.quadratId
  form.value = {
    netWeightKg: '',
    scaleId: '',
    weighedAt: formatStamp(),
    operator: data.value.phone.operator,
  }
  checks.value = { confirmed: true }
  modal.value = 'weigh'
}

function openReweigh(view: QuadratView): void {
  activeId.value = view.quadratId
  form.value = {
    netWeightKg: view.effectiveWeighing ? String(view.effectiveWeighing.netWeightKg) : '',
    at: formatStamp(),
    operator: data.value.phone.operator,
    reason: '',
  }
  checks.value = {}
  modal.value = 'reweigh'
}

function openConfirm(): void {
  modal.value = 'confirm'
}

function openDetail(view: QuadratView): void {
  detailId.value = view.quadratId
  modal.value = 'detail'
}

function openLinkReport(): void {
  reportOptions.value = reportModuleOptions()
  selectedModuleReportId.value = String(reportOptions.value[0]?.id ?? '')
  modal.value = 'linkReport'
}

function openPacket(): void {
  const reportId = selectedReport.value?.id ?? ''
  if (!reportId) {
    showNotice(false, '请先关联一份总结报告')
    return
  }
  packet.value = getReportPacket(reportId)
  modal.value = 'packet'
}

function toggleNote(noteId: string, checked: boolean): void {
  if (checked) {
    if (!selectedNoteIds.value.includes(noteId)) selectedNoteIds.value = [...selectedNoteIds.value, noteId]
  } else {
    selectedNoteIds.value = selectedNoteIds.value.filter((id) => id !== noteId)
  }
}

function onNoteToggle(noteId: string, event: Event): void {
  toggleNote(noteId, (event.target as HTMLInputElement).checked)
}

function applyOutcome(outcome: { ok: boolean; message: string; data: ReconciliationData }): boolean {
  data.value = outcome.data
  showNotice(outcome.ok, outcome.message)
  return outcome.ok
}

function submitZero(withStatement: boolean): void {
  if (!activeId.value) return
  if (withStatement && !form.value.content.trim()) {
    showNotice(false, '请填写现场说明内容，或直接使用现有已确认证据核认')
    return
  }
  const outcome = serviceVerifyZero(
    activeId.value,
    withStatement
      ? {
          statement: {
            content: form.value.content,
            author: form.value.author.trim() || data.value.phone.operator,
            claim: '实收为零',
            cause: '水淹/现场核查',
            confirmed: checks.value.statementConfirmed !== false,
          },
        }
      : {},
  )
  if (applyOutcome(outcome)) closeModal()
}

function submitNote(): void {
  if (!activeId.value) return
  const outcome = serviceAddMissingNote(activeId.value, {
    reason: (form.value.reason || '尚未过磅') as MissingReason,
    explanation: form.value.explanation,
    reporter: form.value.reporter,
  })
  if (applyOutcome(outcome)) closeModal()
}

function submitWeigh(): void {
  if (!activeId.value) return
  const outcome = serviceRegisterWeighing(activeId.value, {
    netWeightKg: form.value.netWeightKg,
    scaleId: form.value.scaleId,
    weighedAt: form.value.weighedAt,
    operator: form.value.operator,
    confirmed: checks.value.confirmed !== false,
  })
  if (applyOutcome(outcome)) closeModal()
}

function submitReweigh(): void {
  if (!activeId.value) return
  const outcome = serviceAddReweigh(activeId.value, {
    netWeightKg: form.value.netWeightKg,
    reason: form.value.reason,
    operator: form.value.operator,
    at: form.value.at,
  })
  if (applyOutcome(outcome)) closeModal()
}

function submitConfirm(): void {
  const outcome = serviceConfirmSummary({})
  if (applyOutcome(outcome)) {
    closeModal()
    packet.value = selectedReport.value ? getReportPacket(selectedReport.value.id) : null
  }
}

function submitLinkReport(): void {
  const row = reportOptions.value.find((item) => String(item.id) === selectedModuleReportId.value)
  if (!row) {
    showNotice(false, '请选择要关联的总结报告')
    return
  }
  const outcome = addReportLinkFromModule(row)
  if (applyOutcome(outcome) && outcome.value) {
    selectedReportId.value = outcome.value.id
    closeModal()
  }
}

function submitLinkNotes(): void {
  if (!selectedReport.value) {
    showNotice(false, '请先选择总结报告')
    return
  }
  if (!selectedNoteIds.value.length) {
    showNotice(false, '请勾选要关联的实收缺报说明')
    return
  }
  const outcome = serviceLinkMissingNotes(selectedReport.value.id, [...selectedNoteIds.value])
  if (applyOutcome(outcome)) selectedNoteIds.value = []
}

function actOpenReview(reviewId: string): void {
  applyOutcome(serviceOpenReview(reviewId))
}

function actCompleteReview(reviewId: string): void {
  applyOutcome(serviceCompleteReview(reviewId, '现场复核完成：零实收证据、旧称重来源与迟到称重归属核对一致'))
}

function resetDemo(): void {
  const confirmed =
    typeof window === 'undefined' || typeof window.confirm !== 'function'
      ? true
      : window.confirm('确定重置样方核认演示数据？本机办理记录将恢复为初始剧本。')
  if (!confirmed) return
  data.value = resetHarvestQuadratData()
  selectedReportId.value = data.value.reports[0]?.id ?? ''
  selectedNoteIds.value = []
  packet.value = null
  modal.value = null
  showNotice(true, '演示数据已重置为初始剧本')
}

function attributionFor(quadratId: string): AttributionCheck[] {
  return checkLateAttribution(data.value).filter((check) => check.quadratId === quadratId)
}

function quadratEvents(quadratId: string) {
  return data.value.events.filter((event) => event.quadratId === quadratId)
}

onMounted(() => {
  reportOptions.value = reportModuleOptions()
})
</script>

<style scoped>
.hq-page {
  --hq-green: #175849;
  --hq-green-soft: #e6ede7;
  --hq-border: #cfdbd5;
  --hq-muted: #50665e;
  --hq-warn: #b45309;
  --hq-warn-bg: #fdf3e3;
  --hq-danger: #b42318;
  --hq-danger-bg: #fdeceb;
  --hq-blue: #1f6feb;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-bottom: 40px;
}
.hq-head {
  display: flex;
  gap: 16px;
  justify-content: space-between;
  align-items: flex-start;
  flex-wrap: wrap;
}
.hq-kicker {
  margin: 0 0 4px;
  color: var(--hq-green);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
}
.hq-head h2 {
  margin: 0 0 6px;
  font-size: clamp(22px, 4vw, 30px);
  color: #192e27;
}
.hq-desc {
  margin: 0;
  max-width: 760px;
  color: var(--hq-muted);
  font-size: 13px;
  line-height: 1.7;
}
.hq-phone {
  flex: 0 0 auto;
  background: var(--hq-green);
  color: #eaf3ee;
  border-radius: 12px;
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 190px;
}
.hq-phone-label { font-size: 11px; opacity: 0.85; }
.hq-phone strong { font-family: 'IBM Plex Mono', monospace; font-size: 18px; letter-spacing: 0.04em; }
.hq-phone small { font-size: 11px; opacity: 0.9; }

.hq-stat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 10px;
}
.hq-stat {
  background: #fff;
  border: 1px solid var(--hq-border);
  border-top: 3px solid #708c70;
  border-radius: 10px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.hq-stat span { color: var(--hq-muted); font-size: 12px; }
.hq-stat strong { font-size: 24px; font-family: 'IBM Plex Mono', monospace; color: #192e27; }
.hq-stat-zero { border-top-color: #2f9e6e; }
.hq-stat-zero strong { color: #177245; }
.hq-stat-wait { border-top-color: #d97706; }
.hq-stat-wait strong { color: var(--hq-warn); }
.hq-stat-weigh { border-top-color: #2563eb; }
.hq-stat-review { border-top-color: #7c3aed; }

.hq-notice {
  margin: 0;
  padding: 10px 14px;
  border-radius: 8px;
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-line;
}
.hq-notice.ok { background: #e8f6ee; border: 1px solid #9fd8bb; color: #14532d; }
.hq-notice.error { background: var(--hq-danger-bg); border: 1px solid #f3b4ae; color: var(--hq-danger); }

.hq-card {
  background: #fff;
  border: 1px solid var(--hq-border);
  border-radius: 12px;
  padding: 16px;
  box-shadow: 0 1px 2px rgb(25 46 39 / 4%);
}
.hq-card-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.hq-card h3 { margin: 0; font-size: 17px; color: #192e27; }
.hq-card h4 { margin: 16px 0 8px; font-size: 14px; color: var(--hq-green); }
.hq-card-sub { margin: 4px 0 0; font-size: 12px; color: var(--hq-muted); line-height: 1.6; }
.hq-big-btn { min-height: 44px; padding: 10px 18px; font-size: 15px; }
.hq-hint { margin: 10px 0 0; font-size: 12.5px; color: var(--hq-muted); line-height: 1.7; }

.hq-summary-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  font-size: 12.5px;
  color: var(--hq-muted);
  margin-bottom: 10px;
}
.hq-table-scroll { overflow-x: auto; border: 1px solid var(--hq-border); border-radius: 8px; }
.hq-table { width: 100%; border-collapse: collapse; font-size: 12.5px; min-width: 720px; }
.hq-table th { background: var(--hq-green-soft); color: #344e40; text-align: left; padding: 8px 10px; white-space: nowrap; }
.hq-table td { border-top: 1px solid var(--hq-border); padding: 8px 10px; vertical-align: top; }
.hq-line-reason { color: var(--hq-warn); font-size: 11.5px; margin-top: 4px; line-height: 1.5; max-width: 260px; }
.hq-totals { display: flex; flex-wrap: wrap; gap: 8px 22px; margin-top: 12px; font-size: 13px; }
.hq-totals b { font-family: 'IBM Plex Mono', monospace; }
.hq-late-box { margin-top: 12px; background: #eef4ff; border: 1px solid #bcd3fb; border-radius: 8px; padding: 10px 12px; font-size: 12.5px; line-height: 1.7; }
.hq-late-box ul { margin: 6px 0 0; padding-left: 18px; }

.hq-q-list { display: flex; flex-direction: column; gap: 12px; }
.hq-quadrat { border-left: 4px solid var(--hq-border); }
.hq-quadrat[data-status='零产已核认'] { border-left-color: #2f9e6e; }
.hq-quadrat[data-status='零产待核认'] { border-left-color: #d97706; }
.hq-quadrat[data-status='待报'] { border-left-color: #b45309; background: #fffdf8; }
.hq-quadrat[data-status='已过磅'] { border-left-color: #2563eb; }
.hq-q-head { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; flex-wrap: wrap; }
.hq-q-title h3 { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 16px; }
.hq-q-title p { margin: 4px 0 0; font-size: 12.5px; color: var(--hq-muted); }
.badge {
  flex: none;
  border-radius: 999px;
  padding: 5px 12px;
  font-size: 12.5px;
  font-weight: 700;
  white-space: nowrap;
}
.badge-zero { background: #e8f6ee; color: #14532d; border: 1px solid #9fd8bb; }
.badge-pending-zero { background: var(--hq-warn-bg); color: var(--hq-warn); border: 1px solid #f0cf9a; }
.badge-wait { background: #fef3c7; color: #92400e; border: 1px solid #f3d488; }
.badge-weighed { background: #e8effe; color: #1d4ed8; border: 1px solid #b9cdfb; }

.tag {
  display: inline-block;
  border-radius: 5px;
  padding: 1px 7px;
  font-size: 11px;
  line-height: 1.7;
  background: #eef2f7;
  color: #475569;
  border: 1px solid #dde5ee;
  white-space: nowrap;
}
.tag-ok { background: #e8f6ee; color: #14532d; border-color: #9fd8bb; }
.tag-warn { background: var(--hq-warn-bg); color: var(--hq-warn); border-color: #f0cf9a; }
.tag-muted { background: #f1f5f9; color: #64748b; border-color: #e2e8f0; }
.tag-flood { background: #e0f2fe; color: #075985; border-color: #7dd3fc; }
.tag-zero-reg { background: #ecfdf5; color: #065f46; border-color: #a7f3d0; }
.tag-late { background: #f3e8ff; color: #6b21a8; border-color: #d8b4fe; }

.hq-reason { margin: 10px 0; font-size: 13px; line-height: 1.7; color: #334155; background: #f8faf9; border-radius: 8px; padding: 8px 10px; }
.hq-meta-row { display: flex; flex-wrap: wrap; gap: 6px 20px; font-size: 12.5px; color: var(--hq-muted); margin-bottom: 10px; }
.hq-meta-row b { color: #192e27; }
.hq-warn-text { color: var(--hq-warn) !important; font-weight: 700; }

.hq-chain { border: 1px dashed var(--hq-border); border-radius: 8px; padding: 10px 12px; margin-bottom: 10px; background: #fcfdfc; }
.hq-chain-title { font-size: 12px; font-weight: 700; color: var(--hq-green); margin-bottom: 8px; }
.hq-w-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.hq-w-item { border: 1px solid var(--hq-border); border-radius: 8px; padding: 8px 10px; background: #fff; }
.hq-w-item.is-superseded { background: #f6f7f9; border-style: dashed; }
.hq-w-item.is-superseded .hq-w-id { text-decoration: line-through; color: #64748b; }
.hq-w-item.is-void { opacity: 0.65; }
.hq-w-line { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 12.5px; }
.hq-w-id { font-family: 'IBM Plex Mono', monospace; font-size: 12.5px; }
.hq-weight { font-weight: 700; font-family: 'IBM Plex Mono', monospace; }
.hq-w-source { margin-top: 4px; font-size: 11.5px; color: var(--hq-muted); line-height: 1.6; }
.hq-prev { margin-top: 6px; font-size: 11.5px; color: #7c3aed; background: #faf5ff; border-radius: 6px; padding: 6px 8px; line-height: 1.6; }
.hq-w-reason { margin-top: 4px; font-size: 11.5px; color: var(--hq-muted); }
.hq-empty-inline { margin: 0; font-size: 12.5px; color: var(--hq-muted); }

.hq-evidence { margin-bottom: 10px; }
.hq-note-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.hq-note-list li { border: 1px solid var(--hq-border); border-radius: 8px; padding: 8px 10px; font-size: 12.5px; }
.hq-note-list p { margin: 6px 0 0; line-height: 1.7; color: #334155; }

.hq-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px; }
.hq-actions .btn { min-height: 42px; padding: 8px 14px; font-size: 13px; }
.hq-action-hint { margin: 8px 0 0; font-size: 11.5px; color: var(--hq-warn); }

.hq-report-select { margin-bottom: 12px; max-width: 520px; }
.hq-field { display: flex; flex-direction: column; gap: 5px; margin-bottom: 12px; font-size: 12.5px; color: var(--hq-muted); font-weight: 600; }
.hq-field input, .hq-field select, .hq-field textarea {
  font: inherit;
  font-weight: 400;
  border: 1px solid #9eafa4;
  border-radius: 8px;
  padding: 9px 10px;
  background: #fff;
  color: #192e27;
  width: 100%;
}
.hq-field textarea { resize: vertical; }
.hq-form-row { display: flex; gap: 12px; flex-wrap: wrap; }
.hq-form-row .hq-field { flex: 1 1 200px; }
.hq-check-inline { display: flex; align-items: center; gap: 8px; font-size: 13px; margin: 6px 0 12px; min-height: 40px; }
.hq-check-inline input { width: 18px; height: 18px; }

.hq-link-area { display: flex; flex-direction: column; gap: 10px; }
.hq-link-count { margin: 0; font-size: 13px; }
.hq-note-picker { display: flex; flex-direction: column; gap: 6px; max-height: 260px; overflow-y: auto; border: 1px solid var(--hq-border); border-radius: 8px; padding: 10px; background: #fcfdfc; }
.hq-check-row { display: flex; gap: 10px; align-items: flex-start; padding: 8px; border-radius: 8px; font-size: 12.5px; cursor: pointer; }
.hq-check-row.linked { background: var(--hq-green-soft); opacity: 0.85; }
.hq-check-row input { width: 18px; height: 18px; margin-top: 2px; flex: none; }
.hq-check-row small { display: block; color: var(--hq-muted); line-height: 1.6; margin-top: 2px; }
.hq-card-actions { display: flex; flex-wrap: wrap; gap: 8px; }

.hq-reviews { margin-top: 16px; display: flex; flex-direction: column; gap: 10px; }
.hq-review { border: 1px solid var(--hq-border); border-radius: 10px; padding: 12px; background: #fcfdfc; }
.hq-review[data-status='已开放'] { border-color: #d8b4fe; background: #faf5ff; }
.hq-review[data-status='已办结'] { opacity: 0.85; background: #f6f8f6; }
.hq-review-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13px; }
.hq-review-q { color: var(--hq-muted); font-size: 12px; }
.hq-review p { margin: 6px 0; font-size: 12.5px; line-height: 1.7; }
.hq-review-detail { color: var(--hq-muted); }
.hq-review-resolution { color: #14532d; }

.hq-event-log { list-style: none; margin: 0; padding: 0; max-height: 320px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; }
.hq-event-log li { display: grid; grid-template-columns: 132px auto 1fr; gap: 8px; font-size: 12px; line-height: 1.6; border-bottom: 1px solid #f0f2f5; padding: 6px 0; }
.hq-event-log time { color: var(--hq-muted); font-family: 'IBM Plex Mono', monospace; font-size: 11px; }
.hq-event-type { color: var(--hq-green); font-weight: 700; white-space: nowrap; }
.hq-event-log--modal { max-height: 240px; }

.hq-modal-backdrop { position: fixed; inset: 0; background: rgb(15 23 42 / 45%); display: grid; place-items: center; padding: 14px; z-index: 50; overflow-y: auto; }
.hq-modal { width: min(680px, 100%); max-height: 92dvh; overflow-y: auto; background: #fff; border-radius: 14px; padding: 20px; box-shadow: 0 24px 60px rgb(15 23 42 / 28%); }
.hq-modal h3 { margin: 0 0 10px; font-size: 18px; }
.hq-modal-reason { font-size: 13px; color: var(--hq-muted); line-height: 1.7; background: #f8faf9; border-radius: 8px; padding: 9px 11px; margin: 0 0 14px; }
.hq-modal-actions { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; margin-top: 14px; }
.hq-modal-actions .btn { min-height: 42px; }
.hq-evidence-ok { background: #e8f6ee; border: 1px solid #9fd8bb; color: #14532d; border-radius: 8px; padding: 9px 12px; font-size: 13px; margin-bottom: 12px; line-height: 1.6; }
.hq-evidence-bad { background: var(--hq-danger-bg); border: 1px solid #f3b4ae; color: var(--hq-danger); border-radius: 8px; padding: 9px 12px; font-size: 13px; margin-bottom: 12px; line-height: 1.6; }
.hq-blockers { background: var(--hq-danger-bg); border: 1px solid #f3b4ae; border-radius: 8px; padding: 10px 12px; margin-bottom: 12px; }
.hq-blockers p { margin: 4px 0; font-size: 13px; color: var(--hq-danger); line-height: 1.6; }
.hq-late-preview { font-size: 12.5px; line-height: 1.8; color: #4c1d95; background: #faf5ff; border-radius: 8px; padding: 9px 12px; }

.hq-detail-dl { display: grid; grid-template-columns: 96px 1fr; gap: 6px 12px; font-size: 13px; margin: 0 0 8px; }
.hq-detail-dl dt { color: var(--hq-muted); }
.hq-detail-dl dd { margin: 0; line-height: 1.6; }
.hq-attribution, .hq-basis-list, .hq-zero-checks, .hq-missing-handling, .hq-next-items { list-style: none; margin: 0 0 8px; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.hq-attribution li, .hq-zero-checks li, .hq-missing-handling li, .hq-next-items li, .hq-basis-list li {
  font-size: 12.5px;
  line-height: 1.7;
  border: 1px solid var(--hq-border);
  border-radius: 8px;
  padding: 7px 10px;
  background: #fcfdfc;
}
.hq-attribution li.bad, .hq-zero-checks li.bad { background: var(--hq-danger-bg); border-color: #f3b4ae; color: var(--hq-danger); }
.hq-basis-list li { display: flex; flex-wrap: wrap; gap: 6px; align-items: baseline; }
.hq-packet-narrative { background: var(--hq-green-soft); border-left: 4px solid var(--hq-green); border-radius: 0 8px 8px 0; padding: 10px 14px; margin-bottom: 12px; }
.hq-packet-narrative p { margin: 6px 0; font-size: 13px; line-height: 1.85; color: #192e27; }

@media (max-width: 720px) {
  .hq-card { padding: 13px; }
  .hq-phone { width: 100%; min-width: 0; }
  .hq-event-log li { grid-template-columns: 1fr; gap: 2px; }
  .hq-event-log time { font-size: 11px; }
  .hq-actions .btn { flex: 1 1 calc(50% - 8px); }
  .hq-modal { padding: 16px; }
  .hq-modal-actions .btn { flex: 1 1 auto; }
}
</style>
