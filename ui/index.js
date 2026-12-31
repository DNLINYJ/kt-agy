// kt-agy dashboard UI. Plain ESM: the dashboard supplies `vue` and the SDK.
import { computed, createApp, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue"
import { ElInput, ElOption, ElPopover, ElSelect, ElTag } from "element-plus"
import {
  ActionButton,
  SettingsGroup,
  SettingsRow,
  confirm,
  defineExtension,
  notify,
  openChat,
  useCreature,
  useExtension,
  useLocale,
  useOwner,
  useSession,
  useWorkContext,
} from "@kohakuterrarium/ui-sdk"

export const POLL_MS = 5000
export const QUOTA_POLL_MS = 60000

// Embedded message fallback so the Tauri desktop app (where bundle fetch omits
// session cookies) still renders localized labels and interpolated percentages.
export const MESSAGES = {
  en: {
    statusTitle: "agy status",
    statusHint:
      "kt-agy runs your own agy. The check opens and closes one agy session; it never sends a prompt.",
    refresh: "Refresh",
    checking: "Checking…",
    binary: "agy binary",
    notFound: "agy not found",
    "source.agy_path": "from the agy_path default below",
    "source.KT_AGY_BIN": "from KT_AGY_BIN",
    "source.PATH": "from PATH",
    "source.~/.local/bin": "from ~/.local/bin",
    version: "Version",
    versionTooOld: "{version}: too old, kt-agy needs {min} or newer. Run `agy update`.",
    signIn: "Sign-in",
    signedIn: "Signed in",
    signedInTier: "Signed in · {tier}",
    notSignedIn: "Not signed in",
    unknown: "Not known",
    loginHint: "kt-agy does not sign in for you. In a terminal, run",
    quotaTitle: "Quota usage",
    quotaHint: "Remaining account quota reported by your signed-in agy.",
    noQuota: "No quota usage: agy is not available or not signed in.",
    quotaUnavailable: "Quota info unavailable",
    quotaDisabled: "disabled",
    quotaRemaining: "{pct}% remaining",
    quotaUsed: "{pct}% used",
    quotaAmountRemaining: "{amount} remaining",
    quotaCredits: "AI credits: {credits}",
    quotaResetIn: "resets in {countdown} · {time}",
    quotaResetAt: "resets at {time}",
    providerWindowWeekly: "7 days",
    providerWindow5h: "5 hours",
    providerUsedLeft: "{used}% used · {left}% left",
    providerResetsIn: "Resets {time} ({countdown})",
    providerResetsAt: "Resets {time}",
    statusQuotaLabel: "agy",
    modelsTitle: "Models",
    modelsHint: "The models your signed-in agy offers.",
    noModels: "No models: agy is not available or not signed in.",
    currentDefault: "agy default",
    thoughtLevels: "thought levels",
    defaultsTitle: "Defaults for agy creatures",
    defaultsHint:
      "Used by every agy creature for a key its controller.extra_body does not set. A creature reads them when it starts.",
    promptMode: "System prompt",
    promptModeHint: "append: add KT's prompt to agy's. replace: KT's prompt replaces agy's.",
    approvalTimeout: "Approval timeout (s)",
    approvalTimeoutHint:
      "Seconds to wait for an answer to an agy permission prompt, then reject. 0 waits forever. Empty: 600.",
    telemetry: "Disable telemetry",
    telemetryHint: "Start agy with --disable-telemetry.",
    skipPermissions: "Skip permission prompts",
    skipPermissionsHint:
      "Start agy with --dangerously-skip-permissions: agy runs its own tools without asking you. KohakuTerrarium plugins that gate tools (sandbox, permission gate) still apply. Off unless you turn it on; a creature can override it with extra_body.skip_permissions.",
    agyPath: "agy_path",
    agyPathHint:
      "Absolute path of the agy binary. Empty: KT_AGY_BIN, then PATH, then ~/.local/bin.",
    agyDefault: "agy default",
    builtinDefault: "default ({value})",
    on: "on",
    off: "off",
    save: "Save defaults",
    revert: "Revert",
    saved: "agy defaults saved",
    saveFailed: "Cannot save the defaults",
    adminOnly: "Only an admin can change the defaults.",
    dashboardTitle: "agy creatures",
    dashboardHint: "Quota usage, running agy creatures and the agy homes they keep.",
    openDashboard: "Open",
    pageTitle: "agy creatures",
    pageHint:
      "Account quota usage, running agy creatures in this KohakuTerrarium process, and the agy homes they keep.",
    runningTitle: "Running agy creatures",
    noCreatures: "No agy creature runs in this KohakuTerrarium process.",
    "activity.idle": "idle",
    "activity.turn": "turn running",
    "activity.steering": "steering",
    "activity.approval": "waiting for approval",
    "activity.stopped": "agy not running",
    openSession: "Open session",
    session: "Session",
    agySession: "agy session",
    notOpened: "not opened yet",
    model: "Model · thought · mode",
    context: "Context",
    tokens: "Last turn tokens",
    tokensInOut: "in {prompt} · out {completion}",
    tokensCached: "cached {cached}",
    tokensReasoning: "thought {reasoning}",
    noUsage: "no usage yet",
    homesTitle: "Saved agy homes",
    homesHint:
      "Each agy creature keeps its own agy home (config and conversations). Homes of deleted KT sessions are not removed automatically.",
    homesTotal: "{n} homes, {size}",
    homesAdminOnly: "Only an admin can see the saved homes.",
    noHomes: "No saved agy homes.",
    orphanedTitle: "Orphaned homes",
    orphanedHint: "{n} homes belong to KT sessions that no longer exist.",
    lastUsed: "last used {time}",
    inUse: "in use",
    sessionMissing: "KT session deleted",
    sessionUnknown: "no session record",
    remove: "Remove",
    removeConfirm:
      "Delete agy home {name} ({size})? Its agy conversations are lost, and a KT session that uses it starts a fresh agy conversation.",
    removed: "Removed {name}",
  },
  "zh-CN": {
    statusTitle: "agy 状态",
    statusHint:
      "kt-agy 运行你本机已登录的 agy。状态检查仅打开并关闭一次 agy 会话，不会发送提示词。",
    refresh: "刷新",
    checking: "正在检查…",
    binary: "agy 可执行文件",
    notFound: "未找到 agy",
    "source.agy_path": "来自下方 agy_path 默认项",
    "source.KT_AGY_BIN": "来自环境变量 KT_AGY_BIN",
    "source.PATH": "来自 PATH",
    "source.~/.local/bin": "来自 ~/.local/bin",
    version: "版本",
    versionTooOld: "{version}：版本过低，kt-agy 需要 {min} 或更高版本。请运行 `agy update`。",
    signIn: "登录状态",
    signedIn: "已登录",
    signedInTier: "已登录 · {tier}",
    notSignedIn: "未登录",
    unknown: "未知",
    loginHint: "kt-agy 不会代管登录凭据。请在终端运行",
    quotaTitle: "额度用量",
    quotaHint: "当前已登录 agy 账号汇报的各模型组剩余额度与重置时间。",
    noQuota: "暂无额度信息：agy 不可用或尚未登录。",
    quotaUnavailable: "额度信息暂不可用",
    quotaDisabled: "未启用",
    quotaRemaining: "剩余 {pct}%",
    quotaUsed: "已用 {pct}%",
    quotaAmountRemaining: "剩余 {amount}",
    quotaCredits: "AI 点数：{credits}",
    quotaResetIn: "{countdown}后重置 · {time}",
    quotaResetAt: "重置于 {time}",
    providerWindowWeekly: "7 天",
    providerWindow5h: "5 小时",
    providerUsedLeft: "已用 {used}% · 剩余 {left}%",
    providerResetsIn: "重置于 {time}（{countdown}后）",
    providerResetsAt: "重置于 {time}",
    statusQuotaLabel: "agy",
    modelsTitle: "可用模型",
    modelsHint: "当前已登录 agy 提供的模型列表。",
    noModels: "暂无模型：agy 不可用或尚未登录。",
    currentDefault: "agy 默认",
    thoughtLevels: "思考等级",
    defaultsTitle: "agy 生物默认选项",
    defaultsHint:
      "供所有未在 controller.extra_body 中显式指定对应键的 agy 生物使用，在生物启动时读取。",
    promptMode: "系统提示词模式",
    promptModeHint:
      "append：将生态瓶提示词追加到 agy 提示词后；replace：用生态瓶提示词替换 agy 提示词。",
    approvalTimeout: "审批超时（秒）",
    approvalTimeoutHint: "等待 agy 权限询问答复的秒数，超时则拒绝；0 表示无限等待，留空默认 600。",
    telemetry: "禁用遥测",
    telemetryHint: "启动 agy 时附加 --disable-telemetry。",
    skipPermissions: "跳过权限询问",
    skipPermissionsHint:
      "启动 agy 时附加 --dangerously-skip-permissions：agy 执行内置工具时不再询问。生态瓶的工具拦截插件（沙盒、权限门禁等）依然生效。",
    agyPath: "agy_path",
    agyPathHint: "agy 可执行文件的绝对路径。留空时依次查找 KT_AGY_BIN、PATH、~/.local/bin。",
    agyDefault: "agy 默认",
    builtinDefault: "默认（{value}）",
    on: "开启",
    off: "关闭",
    save: "保存默认项",
    revert: "还原",
    saved: "已保存 agy 默认项",
    saveFailed: "无法保存默认项",
    adminOnly: "仅管理员可修改默认项。",
    dashboardTitle: "agy 生物与额度看板",
    dashboardHint: "查看 agy 额度用量、运行中的 agy 生物及其保存的 agy 目录。",
    openDashboard: "打开",
    pageTitle: "agy 生物与额度",
    pageHint: "当前生态瓶进程的 agy 账号额度用量、运行中的 agy 生物及其保存的 agy 目录。",
    runningTitle: "运行中的 agy 生物",
    noCreatures: "当前生态瓶进程中没有正在运行的 agy 生物。",
    "activity.idle": "空闲",
    "activity.turn": "对话进行中",
    "activity.steering": "引导中",
    "activity.approval": "等待权限审批",
    "activity.stopped": "agy 未运行",
    openSession: "打开会话",
    session: "会话",
    agySession: "agy 会话",
    notOpened: "尚未打开",
    model: "模型 · 思考 · 模式",
    context: "上下文",
    tokens: "上轮 Token",
    tokensInOut: "输入 {prompt} · 输出 {completion}",
    tokensCached: "缓存 {cached}",
    tokensReasoning: "思考 {reasoning}",
    noUsage: "暂无用量",
    homesTitle: "已保存的 agy 目录",
    homesHint:
      "每个 agy 生物拥有独立的 agy 目录（配置与历史对话）。已删除生态瓶会话的目录不会自动清理。",
    homesTotal: "{n} 个目录，共 {size}",
    homesAdminOnly: "仅管理员可查看已保存的目录。",
    noHomes: "暂无已保存的 agy 目录。",
    orphanedTitle: "孤立目录",
    orphanedHint: "{n} 个目录所属的生态瓶会话已不存在。",
    lastUsed: "最后使用于 {time}",
    inUse: "使用中",
    sessionMissing: "会话已删除",
    sessionUnknown: "无会话记录",
    remove: "移除",
    removeConfirm:
      "确定删除 agy 目录 {name}（{size}）？其中的 agy 对话将丢失，关联会话下次将开启全新对话。",
    removed: "已移除 {name}",
  },
}

function interpolate(text, params = {}) {
  return String(text).replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? `{${name}}`))
}

/** Translate `key` using the host bundle when loaded, falling back to embedded MESSAGES. */
export function translateText(kt, localeCode, key, params = {}) {
  const fromHost = kt?.t?.(key, params)
  if (fromHost != null && fromHost !== key) return fromHost
  const code = String(localeCode || "en")
  const table =
    MESSAGES[code] ||
    (code.toLowerCase().startsWith("zh") ? MESSAGES["zh-CN"] : null) ||
    MESSAGES.en
  const template = table?.[key] ?? MESSAGES.en[key]
  return template == null ? key : interpolate(template, params)
}

function useTranslator(ktOverride = null) {
  const kt = ktOverride || useExtension()
  const locale = useLocale()
  return (key, params) => translateText(kt, locale.value, key, params)
}

/** Bytes as a short human size. */
export function formatBytes(bytes) {
  const n = Number(bytes) || 0
  if (n < 1024) return `${n} B`
  const units = ["KB", "MB", "GB", "TB"]
  let value = n / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`
}

/** "used / size (pct%)" from a usage dict, or "" when agy has not reported it. */
export function contextText(usage) {
  const used = usage?.context_used
  const size = usage?.context_size
  if (used == null) return ""
  if (!size) return `${used.toLocaleString("en-US")}`
  const pct = Math.round((used / size) * 100)
  return `${used.toLocaleString("en-US")} / ${size.toLocaleString("en-US")} (${pct}%)`
}

/** Short per-turn token breakdown from a creature usage dict, or "". */
export function tokensText(usage, t = (k, p) => interpolate(MESSAGES.en[k] || k, p)) {
  if (!usage || (usage.prompt_tokens == null && usage.completion_tokens == null)) return ""
  const fmt = (n) => Number(n || 0).toLocaleString("en-US")
  const parts = [
    t("tokensInOut", {
      prompt: fmt(usage.prompt_tokens),
      completion: fmt(usage.completion_tokens),
    }),
  ]
  if (usage.cached_tokens) parts.push(t("tokensCached", { cached: fmt(usage.cached_tokens) }))
  if (usage.reasoning_tokens)
    parts.push(t("tokensReasoning", { reasoning: fmt(usage.reasoning_tokens) }))
  return parts.join(" · ")
}

/** Local date and time of a unix timestamp (seconds). */
export function formatTime(ts) {
  if (!ts) return ""
  const d = new Date(ts * 1000)
  const pad = (n) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Remaining integer percentage (0..100) of a quota bucket, or null when not percentage-based. */
export function bucketPercent(bucket) {
  if (!bucket || bucket.disabled || typeof bucket.remaining_fraction !== "number") return null
  if (!Number.isFinite(bucket.remaining_fraction)) return null
  const clamped = Math.max(0, Math.min(1, bucket.remaining_fraction))
  return Math.round(clamped * 100)
}

/** Visual tone ("ok" | "warn" | "error" | "muted") of a quota bucket by remaining share. */
export function bucketTone(bucket) {
  if (!bucket || bucket.disabled) return "muted"
  const pct = bucketPercent(bucket)
  if (pct != null) {
    if (pct <= 0) return "error"
    if (pct <= 20) return "warn"
    return "ok"
  }
  if (typeof bucket.remaining_amount === "number" && Number.isFinite(bucket.remaining_amount)) {
    return bucket.remaining_amount <= 0 ? "error" : "ok"
  }
  return "muted"
}

/** Settings → Providers bar tone ("purple" | "amber" | "coral" | null) by used percentage. */
export function providerBarTone(usedPct) {
  if (typeof usedPct !== "number" || !Number.isFinite(usedPct)) return null
  if (usedPct >= 95) return "coral"
  if (usedPct >= 80) return "amber"
  return "purple"
}

/** Compact countdown ("2d 13h", "3h 15m", "12m", "<1m") from milliseconds. */
export function formatCountdown(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return ""
  const totalMinutes = Math.floor(ms / 60000)
  if (totalMinutes < 1) return "<1m"
  const days = Math.floor(totalMinutes / 1440)
  const hours = Math.floor((totalMinutes % 1440) / 60)
  const minutes = totalMinutes % 60
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`
  return `${minutes}m`
}

/** Reset countdown and local timestamp of an ISO reset_time string, or "". */
export function formatResetTime(resetTime, t, nowMs = Date.now(), providerStyle = false) {
  if (!resetTime) return ""
  const parsed = Date.parse(resetTime)
  if (!Number.isFinite(parsed)) return String(resetTime)
  const local = formatTime(parsed / 1000)
  const countdown = formatCountdown(parsed - nowMs)
  if (providerStyle) {
    return countdown
      ? t("providerResetsIn", { countdown, time: local })
      : t("providerResetsAt", { time: local })
  }
  return countdown
    ? t("quotaResetIn", { countdown, time: local })
    : t("quotaResetAt", { time: local })
}

const TONE_RANK = { muted: 0, ok: 1, warn: 2, error: 3 }

/** Pick the quota group matching `model` (if any) and summarize its active buckets for the session bar. */
export function quotaSummary(quota, model = "") {
  const groups = quota?.groups
  if (!Array.isArray(groups) || !groups.length) return null
  const clean = String(model || "")
    .replace(/^agy\//i, "")
    .toLowerCase()
  let chosen = null
  if (clean.includes("claude") || clean.includes("gpt")) {
    chosen = groups.find((g) => /claude|gpt/i.test(g.name))
  } else if (clean) {
    chosen = groups.find((g) => /gemini/i.test(g.name))
  }
  const group = chosen || groups[0]
  const active = (group.buckets || []).filter((b) => !b.disabled)
  const buckets = active.length ? active : group.buckets || []
  const labels = []
  let tone = "muted"
  for (const bucket of buckets) {
    const pct = bucketPercent(bucket)
    if (pct != null) labels.push(`${pct}%`)
    else if (typeof bucket.remaining_amount === "number") labels.push(`${bucket.remaining_amount}`)
    const nextTone = bucketTone(bucket)
    if (TONE_RANK[nextTone] > TONE_RANK[tone]) tone = nextTone
  }
  if (!labels.length) return { group: group.name, text: "—", tone }
  return { group: group.name, text: labels.join(" · "), tone }
}

/** The message of an axios / owner error. */
export function errorMessage(error) {
  const detail = error?.response?.data?.detail
  if (detail && typeof detail === "object" && detail.message) return detail.message
  if (typeof detail === "string") return detail
  return error?.message || String(error)
}

const BOOL_KEYS = ["disable_telemetry", "skip_permissions"]
const TEXT_KEYS = ["agy_path", "system_prompt_mode"]

/** The editable form of a saved defaults dict (every field a string). */
export function formFromDefaults(defaults = {}) {
  const form = {}
  for (const key of TEXT_KEYS) form[key] = defaults[key] ?? ""
  for (const key of BOOL_KEYS) form[key] = key in defaults ? String(!!defaults[key]) : ""
  form.approval_timeout = defaults.approval_timeout == null ? "" : String(defaults.approval_timeout)
  return form
}

/** The defaults dict to save from the form; unset fields are null. */
export function defaultsFromForm(form) {
  const out = {}
  for (const key of TEXT_KEYS) out[key] = String(form[key] ?? "").trim() || null
  for (const key of BOOL_KEYS) out[key] = form[key] === "" ? null : form[key] === "true"
  const timeout = String(form.approval_timeout ?? "").trim()
  out.approval_timeout = timeout === "" ? null : Number(timeout)
  return out
}

/** Status-tag tone of a creature's activity. */
export function activityTone(activity) {
  if (activity === "idle") return "success"
  if (activity === "stopped") return "info"
  if (activity === "approval") return "warning"
  return "primary"
}

export const QuotaGroups = {
  name: "AgyQuotaGroups",
  components: { ElTag },
  props: {
    quota: { type: Object, default: null },
    compact: { type: Boolean, default: false },
  },
  setup() {
    const t = useTranslator()
    function bucketLabel(bucket) {
      if (bucket.disabled) return t("quotaDisabled")
      const pct = bucketPercent(bucket)
      if (pct != null) return t("quotaRemaining", { pct })
      if (typeof bucket.remaining_amount === "number")
        return t("quotaAmountRemaining", {
          amount: bucket.remaining_amount.toLocaleString("en-US"),
        })
      return t("quotaUnavailable")
    }
    function usedLabel(bucket) {
      const pct = bucketPercent(bucket)
      return pct == null ? "" : t("quotaUsed", { pct: Math.max(0, 100 - pct) })
    }
    function resetLabel(bucket) {
      return formatResetTime(bucket.reset_time, t)
    }
    return { t, bucketPercent, bucketTone, bucketLabel, usedLabel, resetLabel }
  },
  template: `
    <div class="agy-quota-groups" :class="{ 'agy-quota-groups--compact': compact }" data-test="quota-groups">
      <div v-for="group in quota?.groups || []" :key="group.name" class="agy-quota-group" data-test="quota-group-row">
        <div class="agy-quota-group-head">
          <span class="agy-quota-group-name" data-test="quota-group-name">{{ group.name }}</span>
          <p v-if="group.description && !compact" class="kt-text-caption agy-hint">{{ group.description }}</p>
        </div>
        <div class="agy-quota-buckets">
          <div v-for="bucket in group.buckets || []" :key="bucket.id" class="agy-quota-bucket" data-test="quota-bucket">
            <div class="agy-quota-bucket-top">
              <span class="agy-quota-bucket-name" data-test="bucket-name">{{ bucket.name }}</span>
              <ElTag v-if="bucket.disabled" size="small" effect="plain" type="info" data-test="bucket-disabled">{{ t("quotaDisabled") }}</ElTag>
              <span v-else class="agy-quota-bucket-value" :data-tone="bucketTone(bucket)" data-test="bucket-value">
                {{ bucketLabel(bucket) }}<span v-if="usedLabel(bucket)" class="agy-quota-used">({{ usedLabel(bucket) }})</span>
              </span>
            </div>
            <div v-if="bucketPercent(bucket) != null" class="agy-quota-track" data-test="bucket-bar">
              <div class="agy-quota-fill" :data-tone="bucketTone(bucket)" :style="{ width: bucketPercent(bucket) + '%' }" />
            </div>
            <p v-if="resetLabel(bucket)" class="kt-text-caption agy-hint" data-test="bucket-reset">{{ resetLabel(bucket) }}</p>
            <p v-else-if="bucket.description && (bucket.disabled || !compact)" class="kt-text-caption agy-hint" data-test="bucket-note">{{ bucket.description }}</p>
          </div>
        </div>
      </div>
    </div>`,
}

/** Inline quota rows injected into Settings → Providers → Google Antigravity (agy). */
export const ProviderRowQuota = {
  name: "AgyProviderRowQuota",
  props: {
    kt: { type: Object, required: true },
    row: { type: Object, default: null },
  },
  setup(props) {
    const t = useTranslator(props.kt)
    const quota = ref(null)
    const error = ref("")
    const initial = ref(true)
    const busy = ref(false)
    let tierBadgeEl = null

    function syncTierBadge(tier) {
      if (!props.row) return
      if (!tier || props.row.querySelector("[data-provider-plan]")) {
        if (tierBadgeEl) {
          tierBadgeEl.remove()
          tierBadgeEl = null
        }
        return
      }
      const nameEl = props.row.querySelector("[data-provider-name]")
      if (!nameEl?.parentElement) return
      if (!tierBadgeEl) {
        tierBadgeEl = document.createElement("span")
        tierBadgeEl.className = "kt-text-caption agy-hint"
        tierBadgeEl.setAttribute("data-kt-agy-provider-plan", "")
        nameEl.after(tierBadgeEl)
      }
      tierBadgeEl.textContent = tier
    }

    watch(
      () => quota.value?.tier,
      (tier) => syncTierBadge(tier),
    )

    onBeforeUnmount(() => {
      if (tierBadgeEl) {
        tierBadgeEl.remove()
        tierBadgeEl = null
      }
    })

    async function load(force = false) {
      busy.value = true
      try {
        const response = await props.kt.api.get(
          "quota",
          force ? { params: { refresh: true } } : undefined,
        )
        quota.value = response.data || null
        error.value = ""
      } catch (err) {
        error.value = errorMessage(err)
      } finally {
        initial.value = false
        busy.value = false
      }
    }

    function windowName(bucket) {
      if (bucket.window === "weekly") return t("providerWindowWeekly")
      if (bucket.window === "5h") return t("providerWindow5h")
      return bucket.name
    }

    function usedPct(bucket) {
      const rem = bucketPercent(bucket)
      return rem == null ? null : Math.max(0, Math.min(100, 100 - rem))
    }

    function valueLabel(bucket) {
      if (bucket.disabled) return t("quotaDisabled")
      const rem = bucketPercent(bucket)
      if (rem != null) return t("providerUsedLeft", { used: 100 - rem, left: rem })
      if (typeof bucket.remaining_amount === "number")
        return t("quotaAmountRemaining", {
          amount: bucket.remaining_amount.toLocaleString("en-US"),
        })
      return t("quotaUnavailable")
    }

    function resetText(bucket) {
      return formatResetTime(bucket.reset_time, t, Date.now(), true)
    }

    onMounted(() => load(false))

    return {
      t,
      quota,
      error,
      initial,
      busy,
      refresh: () => load(true),
      windowName,
      usedPct,
      providerBarTone,
      valueLabel,
      resetText,
    }
  },
  template: `
    <div class="agy-provider-usage" data-provider="agy" data-test="provider-usage">
      <div v-if="initial" class="agy-provider-skeleton" data-test="provider-skeleton" aria-hidden="true" />
      <template v-else>
        <p v-if="error" class="m-0 kt-text-caption agy-error" data-test="provider-error">{{ error }}</p>
        <p v-else-if="quota?.error" class="m-0 kt-text-caption agy-hint" data-test="provider-error">{{ quota.error }}</p>
        <template v-else-if="quota?.groups?.length">
          <div v-for="(group, idx) in quota.groups" :key="group.name" class="agy-provider-group" data-test="provider-group">
            <div class="agy-provider-group-head">
              <h4 class="agy-provider-group-title" data-test="provider-group-name">{{ group.name }}</h4>
              <button v-if="idx === 0" type="button" class="agy-provider-refresh" data-test="provider-refresh" :disabled="busy" @click="refresh">
                <span class="i-carbon-renew" aria-hidden="true" />{{ busy ? t("checking") : t("refresh") }}
              </button>
            </div>
            <div class="agy-provider-grid">
              <div v-for="bucket in group.buckets || []" :key="bucket.id" class="agy-provider-window" data-test="provider-window">
                <div class="agy-provider-window-line">
                  <span data-test="provider-window-name">{{ windowName(bucket) }}</span>
                  <span data-test="provider-window-value">{{ valueLabel(bucket) }}</span>
                </div>
                <div class="agy-provider-bar-track">
                  <div v-if="usedPct(bucket) != null" class="agy-provider-bar-fill" :data-tone="providerBarTone(usedPct(bucket))" :style="{ width: usedPct(bucket) + '%' }" data-test="provider-window-bar" />
                </div>
                <div v-if="resetText(bucket)" class="agy-provider-window-line">
                  <time :datetime="bucket.reset_time" data-test="provider-window-reset">{{ resetText(bucket) }}</time>
                </div>
              </div>
            </div>
          </div>
          <p v-if="quota.remaining_credits != null && quota.remaining_credits > 0" class="m-0 kt-text-caption agy-hint" data-test="provider-credits">{{ t("quotaCredits", { credits: quota.remaining_credits }) }}</p>
        </template>
      </template>
    </div>`,
}

/** Watch for `[data-place="provider:agy"]` in Settings → Providers and mount ProviderRowQuota inside it. */
export function installProvidersQuotaPortal(kt) {
  if (typeof document === "undefined" || !document.body) return () => {}
  let app = null
  let hostEl = null

  function unmount() {
    if (app) {
      app.unmount()
      app = null
    }
    if (hostEl) {
      hostEl.remove()
      hostEl = null
    }
  }

  function sync() {
    const row = document.querySelector('[data-place="provider:agy"]')
    const ready = row && row.getAttribute("data-provider-state") === "ready"
    if (!ready) {
      unmount()
      return
    }
    if (hostEl && row.contains(hostEl)) return
    unmount()
    hostEl = document.createElement("div")
    hostEl.setAttribute("data-kt-agy-provider-usage", "")
    row.appendChild(hostEl)
    app = createApp(ProviderRowQuota, { kt, row })
    app.mount(hostEl)
  }

  const observer = new MutationObserver(sync)
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-provider-state", "data-place"],
  })
  sync()

  const dispose = () => {
    observer.disconnect()
    unmount()
  }
  kt.onDispose?.(dispose)
  return dispose
}

export const ProvidersRailBridge = {
  name: "AgyProvidersRailBridge",
  template: `<span hidden data-test="providers-bridge" />`,
}

const CONTROLS = {
  ActionButton,
  ElInput,
  ElOption,
  ElPopover,
  ElSelect,
  ElTag,
  QuotaGroups,
  SettingsGroup,
  SettingsRow,
}

export const SettingsSection = {
  name: "AgySettings",
  components: CONTROLS,
  setup() {
    const kt = useExtension()
    const t = useTranslator(kt)
    const owner = useOwner()
    const busy = ref("")
    const state = computed(() => owner.state.value || {})
    const status = computed(() => state.value.status || null)
    const checking = computed(() => !!state.value.checking || !status.value)
    const checkingQuota = computed(() => !!state.value.checking_quota || checking.value)
    const promptModes = computed(() => state.value.choices?.prompt_mode || [])
    const models = computed(() => status.value?.models || [])
    const quota = computed(() => status.value?.quota || null)
    const form = reactive(formFromDefaults({}))
    const saved = ref(JSON.stringify(formFromDefaults({})))
    const dirty = computed(() => JSON.stringify({ ...form }) !== saved.value)

    watch(
      () => state.value.defaults,
      (defaults) => {
        const next = formFromDefaults(defaults || {})
        if (!dirty.value) Object.assign(form, next)
        saved.value = JSON.stringify(next)
      },
      { immediate: true },
    )

    const binary = computed(() => {
      const s = status.value
      if (!s) return { text: t("checking"), tone: "muted" }
      if (!s.found) return { text: s.error || t("notFound"), tone: "error" }
      return { text: s.binary, tone: "ok", hint: t(`source.${s.source}`) }
    })
    const version = computed(() => {
      const s = status.value
      if (!s?.version) return { text: s?.found ? s?.error || "" : "", tone: "muted" }
      if (s.supported === false)
        return {
          text: t("versionTooOld", { version: s.version, min: s.min_version }),
          tone: "warn",
        }
      return { text: s.version, tone: "ok" }
    })
    const signin = computed(() => {
      const s = status.value
      if (checking.value) return { text: t("checking"), tone: "muted" }
      if (s?.signed_in === true)
        return {
          text: s.tier ? t("signedInTier", { tier: s.tier }) : t("signedIn"),
          tone: "ok",
        }
      if (s?.signed_in === false) return { text: t("notSignedIn"), tone: "warn", login: true }
      if (s?.supported && s?.error) return { text: s.error, tone: "error" }
      return { text: t("unknown"), tone: "muted" }
    })

    function modelHint(model) {
      const parts = []
      if (model.name && model.name !== model.id) parts.push(model.id)
      if (model.thought_levels?.length)
        parts.push(`${t("thoughtLevels")}: ${model.thought_levels.join(", ")}`)
      return parts.join(" · ")
    }

    async function refresh() {
      busy.value = "refresh"
      try {
        await owner.call("refresh")
      } catch (error) {
        notify(errorMessage(error), "error")
      } finally {
        busy.value = ""
      }
    }

    async function refreshQuota() {
      busy.value = "quota"
      try {
        await owner.call("refresh_quota")
      } catch (error) {
        notify(errorMessage(error), "error")
      } finally {
        busy.value = ""
      }
    }

    // CLI login happens outside KT. Reuse the manual probe only when the
    // user returns to a signed-out view, never on a background timer.
    function recheckSignIn() {
      if (document.hidden || busy.value || checking.value) return
      if (status.value?.signed_in === false) refresh()
    }

    // The first owner snapshot can be cached. Later pushes include the
    // result of our own probe, so never retry in response to those.
    watch(
      owner.state,
      (next, previous) => {
        if (next && !previous) recheckSignIn()
      },
      { immediate: true },
    )
    onMounted(() => {
      window.addEventListener("focus", recheckSignIn)
      document.addEventListener("visibilitychange", recheckSignIn)
    })
    onBeforeUnmount(() => {
      window.removeEventListener("focus", recheckSignIn)
      document.removeEventListener("visibilitychange", recheckSignIn)
    })

    async function save() {
      busy.value = "save"
      try {
        const result = await owner.call("save_defaults", { defaults: defaultsFromForm(form) })
        if (result?.ok === false) {
          notify(result.message || t("saveFailed"), "error")
          return
        }
        const next = formFromDefaults(result?.defaults || {})
        Object.assign(form, next)
        saved.value = JSON.stringify(next)
        notify(t("saved"), "success")
      } catch (error) {
        notify(errorMessage(error), "error")
      } finally {
        busy.value = ""
      }
    }

    function revert() {
      Object.assign(form, JSON.parse(saved.value))
    }

    return {
      t,
      busy,
      state,
      status,
      checking,
      checkingQuota,
      promptModes,
      models,
      quota,
      form,
      dirty,
      binary,
      version,
      signin,
      modelHint,
      refresh,
      refreshQuota,
      save,
      revert,
      openDashboard: () => kt.openTab("creatures"),
    }
  },
  template: `
    <div class="agy-stack">
      <SettingsGroup :title="t('statusTitle')" :description="t('statusHint')">
        <template #action>
          <ActionButton size="sm" icon="i-carbon-renew" data-test="refresh" :disabled="!!busy || checking" @click="refresh">{{ checking ? t("checking") : t("refresh") }}</ActionButton>
        </template>
        <SettingsRow :title="t('binary')" :hint="binary.hint" :status="binary.text" :tone="binary.tone" data-test="binary" />
        <SettingsRow :title="t('version')" :status="version.text" :tone="version.tone" data-test="version" />
        <SettingsRow :title="t('signIn')" :status="signin.text" :tone="signin.tone" data-test="signin">
          <template #detail>
            <p v-if="signin.login" class="kt-text-caption agy-hint" data-test="login-hint">{{ t("loginHint") }} <code>{{ status?.login_command || "agy acp --login" }}</code></p>
          </template>
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup :title="t('quotaTitle')" :description="t('quotaHint')" data-test="quota-section">
        <template #action>
          <div class="agy-group-actions">
            <ElTag v-if="quota?.remaining_credits != null" size="small" effect="plain" data-test="quota-credits">{{ t("quotaCredits", { credits: quota.remaining_credits }) }}</ElTag>
            <ActionButton size="sm" icon="i-carbon-renew" data-test="refresh-quota" :disabled="!!busy || checkingQuota" @click="refreshQuota">{{ checkingQuota ? t("checking") : t("refresh") }}</ActionButton>
          </div>
        </template>
        <QuotaGroups v-if="quota?.groups?.length" :quota="quota" />
        <p v-else-if="quota?.error" class="kt-text-body agy-empty" data-test="quota-error">{{ quota.error }}</p>
        <p v-else class="kt-text-body agy-empty" data-test="no-quota">{{ checkingQuota ? t("checking") : t("noQuota") }}</p>
      </SettingsGroup>

      <SettingsGroup :title="t('modelsTitle')" :description="t('modelsHint')">
        <template #action>
          <ActionButton size="sm" icon="i-carbon-renew" data-test="refresh-models" :disabled="!!busy || checking" @click="refresh">{{ t("refresh") }}</ActionButton>
        </template>
        <p v-if="!models.length" class="kt-text-body agy-empty" data-test="no-models">{{ checking ? t("checking") : t("noModels") }}</p>
        <SettingsRow v-for="model in models" :key="model.id" :title="model.name || model.id" :hint="modelHint(model)" inline data-test="model">
          <ElTag v-if="model.id === status?.default_model" size="small" effect="plain" type="success" data-test="default-model">{{ t("currentDefault") }}</ElTag>
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup :title="t('defaultsTitle')" :description="t('defaultsHint')">
        <SettingsRow :title="t('promptMode')" :hint="t('promptModeHint')">
          <ElSelect v-model="form.system_prompt_mode" size="small" style="width: 10rem" :empty-values="[null, undefined]" data-test="system_prompt_mode" :disabled="!state.can_edit">
            <ElOption value="" :label="t('builtinDefault', { value: 'append' })" />
            <ElOption v-for="mode in promptModes" :key="mode" :value="mode" :label="mode" />
          </ElSelect>
        </SettingsRow>
        <SettingsRow :title="t('approvalTimeout')" :hint="t('approvalTimeoutHint')">
          <ElInput v-model="form.approval_timeout" size="small" style="width: 10rem" type="number" min="0" step="1" placeholder="600" data-test="approval_timeout" :disabled="!state.can_edit" />
        </SettingsRow>
        <SettingsRow :title="t('telemetry')" :hint="t('telemetryHint')">
          <ElSelect v-model="form.disable_telemetry" size="small" style="width: 10rem" :empty-values="[null, undefined]" data-test="disable_telemetry" :disabled="!state.can_edit">
            <ElOption value="" :label="t('builtinDefault', { value: t('on') })" />
            <ElOption value="true" :label="t('on')" />
            <ElOption value="false" :label="t('off')" />
          </ElSelect>
        </SettingsRow>
        <SettingsRow :title="t('skipPermissions')" :hint="t('skipPermissionsHint')">
          <ElSelect v-model="form.skip_permissions" size="small" style="width: 10rem" :empty-values="[null, undefined]" data-test="skip_permissions" :disabled="!state.can_edit">
            <ElOption value="" :label="t('builtinDefault', { value: t('off') })" />
            <ElOption value="true" :label="t('on')" />
            <ElOption value="false" :label="t('off')" />
          </ElSelect>
        </SettingsRow>
        <SettingsRow :title="t('agyPath')" :hint="t('agyPathHint')">
          <ElInput v-model="form.agy_path" size="small" style="width: 20rem; max-width: 100%" placeholder="/usr/local/bin/agy" autocomplete="off" data-test="agy_path" :disabled="!state.can_edit" />
        </SettingsRow>
        <div class="agy-form-actions">
          <span v-if="!state.can_edit" class="kt-text-caption agy-hint" data-test="admin-only">{{ t("adminOnly") }}</span>
          <ActionButton variant="ghost" data-test="revert" :disabled="!dirty" @click="revert">{{ t("revert") }}</ActionButton>
          <ActionButton variant="primary" data-test="save" :disabled="!!busy || !dirty || !state.can_edit" @click="save">{{ t("save") }}</ActionButton>
        </div>
      </SettingsGroup>

      <SettingsGroup>
        <SettingsRow :title="t('dashboardTitle')" :hint="t('dashboardHint')">
          <ActionButton icon="i-carbon-launch" data-test="open-dashboard" @click="openDashboard">{{ t("openDashboard") }}</ActionButton>
        </SettingsRow>
      </SettingsGroup>
    </div>`,
}

export const CreaturesTab = {
  name: "AgyCreaturesTab",
  components: CONTROLS,
  setup() {
    const kt = useExtension()
    const t = useTranslator(kt)
    const creatures = ref([])
    const creaturesError = ref("")
    const quota = ref(null)
    const quotaError = ref("")
    const homes = ref([])
    const homesError = ref("")
    const loaded = ref(false)
    const busy = ref("")
    let timer = null

    async function loadCreatures() {
      try {
        const response = await kt.api.get("creatures")
        creatures.value = response.data?.creatures || []
        creaturesError.value = ""
      } catch (error) {
        creaturesError.value = errorMessage(error)
      }
    }

    async function loadQuota(force = false) {
      try {
        const response = await kt.api.get(
          "quota",
          force ? { params: { refresh: true } } : undefined,
        )
        quota.value = response.data || null
        quotaError.value = ""
      } catch (error) {
        if (error?.response?.status === 404) {
          quota.value = null
          quotaError.value = ""
          return
        }
        quotaError.value = errorMessage(error)
      }
    }

    async function loadHomes() {
      try {
        const response = await kt.api.get("homes")
        homes.value = response.data?.homes || []
        homesError.value = ""
      } catch (error) {
        homes.value = []
        homesError.value =
          error?.response?.status === 403 ? t("homesAdminOnly") : errorMessage(error)
      }
    }

    async function refresh(forceQuota = false) {
      busy.value = "refresh"
      try {
        await Promise.all([loadCreatures(), loadQuota(forceQuota), loadHomes()])
      } finally {
        loaded.value = true
        busy.value = ""
      }
    }

    async function refreshQuota() {
      busy.value = "quota"
      try {
        await loadQuota(true)
      } finally {
        busy.value = ""
      }
    }

    async function open(row) {
      try {
        await openChat({ sessionId: row.graph_id, creatureId: row.creature_id })
      } catch (error) {
        notify(errorMessage(error), "error")
      }
    }

    async function remove(home) {
      const question = t("removeConfirm", { name: home.name, size: formatBytes(home.size) })
      if (!(await confirm(question))) return
      busy.value = home.name
      try {
        await kt.api.delete(`homes/${encodeURIComponent(home.name)}`)
        notify(t("removed", { name: home.name }), "success")
      } catch (error) {
        notify(errorMessage(error), "error")
      } finally {
        busy.value = ""
      }
      await loadHomes()
    }

    const totalSize = computed(() => homes.value.reduce((sum, h) => sum + (h.size || 0), 0))
    const orphaned = computed(() => homes.value.filter((h) => h.session === "missing" && !h.in_use))
    const rowTokens = (usage) => tokensText(usage, t)

    onMounted(() => {
      refresh(false)
      timer = setInterval(loadCreatures, POLL_MS)
    })
    onBeforeUnmount(() => clearInterval(timer))

    return {
      t,
      creatures,
      creaturesError,
      quota,
      quotaError,
      homes,
      homesError,
      loaded,
      busy,
      totalSize,
      orphaned,
      refresh: () => refresh(true),
      refreshQuota,
      open,
      remove,
      activityTone,
      contextText,
      rowTokens,
      formatBytes,
      formatTime,
    }
  },
  template: `
    <div class="kt-v2 agy-page">
      <header class="agy-page-head">
        <div>
          <h2 class="kt-text-title agy-page-title">{{ t("pageTitle") }}</h2>
          <p class="kt-text-body agy-hint">{{ t("pageHint") }}</p>
        </div>
        <ActionButton size="sm" icon="i-carbon-renew" data-test="refresh" :disabled="!!busy" @click="refresh">{{ t("refresh") }}</ActionButton>
      </header>

      <SettingsGroup v-if="quota || quotaError" :title="t('quotaTitle')" :description="quota?.description || t('quotaHint')" data-test="quota-section">
        <template #action>
          <div class="agy-group-actions">
            <ElTag v-if="quota?.remaining_credits != null" size="small" effect="plain" data-test="quota-credits">{{ t("quotaCredits", { credits: quota.remaining_credits }) }}</ElTag>
            <ActionButton size="sm" icon="i-carbon-renew" data-test="refresh-quota" :disabled="!!busy" @click="refreshQuota">{{ t("refresh") }}</ActionButton>
          </div>
        </template>
        <p v-if="quotaError" class="kt-text-body agy-empty agy-error" data-test="quota-error">{{ quotaError }}</p>
        <QuotaGroups v-else-if="quota?.groups?.length" :quota="quota" />
        <p v-else-if="quota?.error" class="kt-text-body agy-empty" data-test="quota-error">{{ quota.error }}</p>
        <p v-else class="kt-text-body agy-empty" data-test="no-quota">{{ t("noQuota") }}</p>
      </SettingsGroup>

      <SettingsGroup :title="t('runningTitle')">
        <p v-if="creaturesError" class="kt-text-body agy-empty agy-error" data-test="creatures-error">{{ creaturesError }}</p>
        <p v-else-if="loaded && !creatures.length" class="kt-text-body agy-empty" data-test="no-creatures">{{ t("noCreatures") }}</p>
        <SettingsRow v-for="row in creatures" :key="row.creature_id" :title="row.name" :hint="row.session_name || row.graph_id" data-test="creature">
          <template #detail>
            <p class="kt-text-caption agy-hint">{{ t("agySession") }}: <code data-test="agy-session">{{ row.agy_session_id || t("notOpened") }}</code></p>
            <p class="kt-text-caption agy-hint">{{ t("model") }}: <span data-test="model">{{ row.model || "-" }} · {{ row.thought_level || t("agyDefault") }} · {{ row.mode || t("agyDefault") }}</span></p>
            <p class="kt-text-caption agy-hint">{{ t("context") }}: <span data-test="context">{{ contextText(row.usage) || t("noUsage") }}</span></p>
            <p v-if="rowTokens(row.usage)" class="kt-text-caption agy-hint">{{ t("tokens") }}: <span data-test="tokens">{{ rowTokens(row.usage) }}</span></p>
          </template>
          <ElTag size="small" effect="plain" :type="activityTone(row.activity)" data-test="activity">{{ t("activity." + row.activity) }}</ElTag>
          <ActionButton size="sm" icon="i-carbon-chat" data-test="open" @click="open(row)">{{ t("openSession") }}</ActionButton>
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup :title="t('homesTitle')" :description="t('homesHint')">
        <template #action>
          <span v-if="homes.length" class="kt-text-caption agy-hint" data-test="homes-total">{{ t("homesTotal", { n: homes.length, size: formatBytes(totalSize) }) }}</span>
        </template>
        <p v-if="homesError" class="kt-text-body agy-empty" :class="{ 'agy-error': homesError !== t('homesAdminOnly') }" data-test="homes-error">{{ homesError }}</p>
        <p v-else-if="loaded && !homes.length" class="kt-text-body agy-empty" data-test="no-homes">{{ t("noHomes") }}</p>
        <SettingsRow v-if="orphaned.length" :title="t('orphanedTitle')" :status="t('orphanedHint', { n: orphaned.length })" tone="warn" data-test="orphaned" />
        <SettingsRow v-for="home in homes" :key="home.name" :title="home.name" :hint="formatBytes(home.size) + ' · ' + t('lastUsed', { time: formatTime(home.last_used) })" data-test="home">
          <template #detail>
            <p v-if="home.store" class="kt-text-caption agy-hint" data-test="home-store">{{ home.store }}</p>
          </template>
          <ElTag v-if="home.in_use" size="small" effect="plain" type="success" data-test="in-use">{{ t("inUse") }}</ElTag>
          <ElTag v-else-if="home.session === 'missing'" size="small" effect="plain" type="danger" data-test="session-missing">{{ t("sessionMissing") }}</ElTag>
          <ElTag v-else-if="home.session === 'unknown'" size="small" effect="plain" type="info" data-test="session-unknown">{{ t("sessionUnknown") }}</ElTag>
          <ActionButton size="sm" icon="i-carbon-trash-can" data-test="remove" :disabled="home.in_use || !!busy" @click="remove(home)">{{ t("remove") }}</ActionButton>
        </SettingsRow>
      </SettingsGroup>
    </div>`,
}

export const QuotaStatusItem = {
  name: "AgyQuotaStatusItem",
  components: { ActionButton, ElPopover, QuotaGroups },
  setup() {
    const kt = useExtension()
    const t = useTranslator(kt)
    const session = useSession()
    const creature = useCreature()
    const work = useWorkContext()
    const rows = ref([])
    const quota = ref(null)
    const quotaError = ref("")
    const busy = ref(false)
    let timer = null

    const sessionCreatures = computed(() => {
      const sid = session.value?.id
      if (!sid) return rows.value
      return rows.value.filter((row) => row.graph_id === sid)
    })

    const focusedRow = computed(() => {
      const target = creature.value?.name
      if (target) {
        return (
          sessionCreatures.value.find((row) => row.name === target || row.creature_id === target) ||
          (target === "root" ? sessionCreatures.value[0] || null : null)
        )
      }
      return sessionCreatures.value[0] || null
    })

    const creatureIsAgy = computed(() =>
      String(creature.value?.model || "")
        .toLowerCase()
        .startsWith("agy/"),
    )

    const hasAgy = computed(() => Boolean(sessionCreatures.value.length || creatureIsAgy.value))

    const activeModel = computed(() =>
      creatureIsAgy.value
        ? creature.value.model
        : focusedRow.value?.model ||
          sessionCreatures.value[0]?.model ||
          creature.value?.model ||
          "",
    )
    const summary = computed(() => quotaSummary(quota.value, activeModel.value))
    const focusedContext = computed(() => contextText(focusedRow.value?.usage))
    const focusedTokens = computed(() => tokensText(focusedRow.value?.usage, t))

    async function loadCreatures() {
      try {
        const response = await kt.api.get("creatures")
        rows.value = response.data?.creatures || []
      } catch {
        rows.value = []
      }
    }

    async function loadQuota(force = false) {
      if (!hasAgy.value) return
      busy.value = true
      try {
        const response = await kt.api.get(
          "quota",
          force ? { params: { refresh: true } } : undefined,
        )
        quota.value = response.data || null
        quotaError.value = ""
      } catch (error) {
        quotaError.value = errorMessage(error)
      } finally {
        busy.value = false
      }
    }

    async function refresh(force = false) {
      await loadCreatures()
      if (hasAgy.value) await loadQuota(force)
    }

    watch(hasAgy, (present) => {
      if (present && !quota.value && !busy.value) loadQuota(false)
    })

    watch(
      () => session.value?.id,
      () => {
        refresh(false)
      },
    )

    let completedBaseline = null
    watch(
      () => work.value?.completed,
      (completed) => {
        if (completed == null) {
          completedBaseline = null
          return
        }
        if (completedBaseline != null && completed > completedBaseline && hasAgy.value) {
          refresh(true)
        }
        completedBaseline = completed
      },
      { immediate: true },
    )

    onMounted(() => {
      refresh(false)
      timer = setInterval(() => refresh(false), QUOTA_POLL_MS)
    })
    onBeforeUnmount(() => clearInterval(timer))

    return {
      t,
      hasAgy,
      quota,
      quotaError,
      busy,
      focusedRow,
      focusedContext,
      focusedTokens,
      summary,
      refresh: () => refresh(true),
      openDashboard: () => kt.openTab("creatures"),
    }
  },
  template: `
    <ElPopover v-if="hasAgy" trigger="click" :width="340" placement="bottom-end">
      <template #reference>
        <button type="button" class="agy-status-pill" data-test="status-pill">
          <span class="agy-status-dot" :data-tone="summary?.tone || 'muted'" data-test="status-dot" />
          <span class="agy-status-text" data-test="status-text">{{ t("statusQuotaLabel") }} {{ summary?.text || "—" }}</span>
        </button>
      </template>
      <div class="kt-v2 agy-popover" data-test="status-popover">
        <div class="agy-popover-head">
          <span class="agy-popover-title">{{ t("quotaTitle") }}</span>
          <div class="agy-group-actions">
            <ActionButton size="sm" variant="ghost" icon="i-carbon-renew" data-test="status-refresh" :disabled="busy" @click="refresh">{{ t("refresh") }}</ActionButton>
            <ActionButton size="sm" variant="ghost" icon="i-carbon-launch" data-test="status-open" @click="openDashboard">{{ t("openDashboard") }}</ActionButton>
          </div>
        </div>
        <div v-if="focusedRow" class="agy-popover-creature" data-test="status-creature">
          <p class="kt-text-caption"><strong>{{ focusedRow.name }}</strong> · {{ focusedRow.model || "-" }}</p>
          <p v-if="focusedContext" class="kt-text-caption agy-hint">{{ t("context") }}: {{ focusedContext }}</p>
          <p v-if="focusedTokens" class="kt-text-caption agy-hint">{{ t("tokens") }}: {{ focusedTokens }}</p>
        </div>
        <p v-if="quotaError" class="kt-text-caption agy-error" data-test="status-error">{{ quotaError }}</p>
        <QuotaGroups v-else-if="quota?.groups?.length" :quota="quota" compact />
        <p v-else-if="quota?.error" class="kt-text-caption agy-hint" data-test="status-error">{{ quota.error }}</p>
        <p v-else class="kt-text-caption agy-hint" data-test="status-empty">{{ busy ? t("checking") : t("noQuota") }}</p>
      </div>
    </ElPopover>`,
}

export default defineExtension((kt) => {
  kt.registerSettingsSection("agy", SettingsSection)
  kt.registerTab("creatures", CreaturesTab)
  kt.registerStatusItem("quota", QuotaStatusItem)
  kt.registerRailGroup("providers-bridge", ProvidersRailBridge)
  installProvidersQuotaPortal(kt)
})
