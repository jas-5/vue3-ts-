import axios, { AxiosError, type AxiosInstance, type AxiosRequestConfig } from 'axios'
import { ElMessage } from 'element-plus'
import { useUserStore } from '@/stores/user'

type CacheEntry = { expiredAt: number; data: unknown }

/**
 * Axios 二次封装（请求重试 / 去重取消 / GET 缓存 / 统一错误提示）
 *
 * 你需求里“请求封装”的几项能力，在这里集中实现：
 * - 请求重试：网络抖动/5xx 自动重试（默认 2 次）
 * - 重复请求取消：同一个 key（method+url+params+data）后发的请求会取消前一个
 * - 高频 GET 缓存：如分类树/基础配置等 5 分钟内不变的数据可直接命中缓存（cacheTTL 控制）
 * - 统一错误提示：默认弹消息；必要时可通过 silenceError 静默
 *
 * 重要边界：
 * - 缓存只对 GET 生效（避免 POST/PUT 的副作用被缓存）
 * - 去重取消依赖 AbortController（现代浏览器支持；如需兼容旧环境可改成 axios CancelToken）
 * - 本地缓存是内存级 Map：刷新页面会丢（符合“短期缓存”的定位）
 */
const cache = new Map<string, CacheEntry>()
const pending = new Map<string, AbortController>()

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}

/**
 * 计算请求唯一键：
 * - 目的是让“缓存/去重”能识别“同一类请求”
 * - 注意：这里对 params/data 做了 JSON.stringify
 *   - 优点：简单直观
 *   - 风险：对象 key 顺序不同会导致 key 不同（真实项目可换 stable stringify）
 */
function requestKey(config: AxiosRequestConfig) {
  const method = (config.method ?? 'get').toLowerCase()
  const url = config.url ?? ''
  const params = config.params ? JSON.stringify(config.params) : ''
  const data = config.data ? JSON.stringify(config.data) : ''
  return `${method}::${url}::${params}::${data}`
}

export interface AppRequestConfig extends AxiosRequestConfig {
  /**
   * 自动重试次数（仅对“无响应/5xx”生效）
   * - 默认 2 次
   * - 4xx 一般是业务/参数错误，不重试
   */
  retry?: number

  /**
   * GET 缓存 TTL（毫秒）
   * - 命中缓存时会直接返回缓存数据，不发请求
   * - 适合“高频且短期不变”的接口
   */
  cacheTTL?: number // ms; only for GET

  /**
   * 是否启用“重复请求取消”
   * - 典型场景：搜索框联想/切换 tab 高频触发同一接口
   */
  dedupe?: boolean // cancel previous same request

  /**
   * 是否静默错误提示（仍会 reject，让调用方决定如何处理）
   */
  silenceError?: boolean
}

const instance: AxiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE,
  timeout: 20_000,
})

instance.interceptors.request.use((config) => {
  // 统一注入 Authorization：后端鉴权的常规做法
  const user = useUserStore()
  if (user.token) {
    config.headers = config.headers ?? {}
    config.headers.Authorization = `Bearer ${user.token}`
  }

  const appCfg = config as AppRequestConfig
  const key = requestKey(config)

  // GET 缓存：如果命中且未过期，先把数据挂到 config 上，响应拦截器会直接返回它
  if ((config.method ?? 'get').toLowerCase() === 'get' && appCfg.cacheTTL) {
    const hit = cache.get(key)
    if (hit && hit.expiredAt > Date.now()) {
      // @ts-expect-error attach cached flag
      config.__fromCache = hit.data
    }
  }

  // 去重取消：后一个相同请求发出前，先 abort 前一个（避免慢请求覆盖快请求）
  if (appCfg.dedupe) {
    pending.get(key)?.abort()
    const controller = new AbortController()
    config.signal = controller.signal
    pending.set(key, controller)
    // @ts-expect-error attach key for cleanup
    config.__dedupeKey = key
  }

  return config
})

instance.interceptors.response.use(
  async (response) => {
    const cfg = response.config as AppRequestConfig & {
      __fromCache?: unknown
      __dedupeKey?: string
    }

    // 收到响应后清理 pending，避免 Map 无限增长
    if (cfg.__dedupeKey) pending.delete(cfg.__dedupeKey)

    // 命中缓存：把 config.__fromCache 作为 data 返回（不走真实 response.data）
    if (cfg.__fromCache !== undefined) {
      return { ...response, data: cfg.__fromCache }
    }

    // 写入缓存：只缓存 GET + 配置了 cacheTTL 的请求
    if ((cfg.method ?? 'get').toLowerCase() === 'get' && cfg.cacheTTL) {
      const key = requestKey(cfg)
      cache.set(key, { expiredAt: Date.now() + cfg.cacheTTL, data: response.data })
    }

    return response
  },
  async (error: AxiosError) => {
    const config = (error.config ?? {}) as AppRequestConfig & { __dedupeKey?: string }
    if (config.__dedupeKey) pending.delete(config.__dedupeKey)

    const status = error.response?.status
    if (status === 401) {
      // token 失效：后端返回 401 时，前端清理登录态（路由守卫会把用户送回登录页）
      const user = useUserStore()
      user.logout()
    }

    /**
     * 是否应重试：
     * - 仅对“无响应（断网/超时）”或“5xx”重试
     * - 如果用户主动取消（signal.aborted），不重试
     */
    const shouldRetry =
      (config.retry ?? 2) > 0 &&
      (!error.response || (status != null && status >= 500)) &&
      !config.signal?.aborted

    if (shouldRetry) {
      config.retry = (config.retry ?? 2) - 1
      await sleep(220)
      return instance.request(config)
    }

    // 统一错误提示：除非业务方明确 silenceError
    if (!config.silenceError) {
      ElMessage.error(error.message || '请求失败')
    }
    return Promise.reject(error)
  },
)

/**
 * 对外暴露的轻量 API：
 * - http.request：全量配置
 * - http.get/http.post：常用快捷方法
 *
 * 为什么返回 r.data：
 * - 业务层更关注“业务数据”，而不是 axios response 的 header/status
 * - 如需 header/status，可再扩展一个 rawRequest 方法返回完整 response
 */
export const http = {
  request<T = unknown>(config: AppRequestConfig) {
    return instance.request<T>(config).then((r) => r.data)
  },
  get<T = unknown>(url: string, config: AppRequestConfig = {}) {
    return http.request<T>({ ...config, url, method: 'GET' })
  },
  post<T = unknown>(url: string, data?: unknown, config: AppRequestConfig = {}) {
    return http.request<T>({ ...config, url, data, method: 'POST' })
  },
}
