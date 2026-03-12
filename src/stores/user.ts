import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { LoginRequest, LoginResponse, UserProfile, UserRole } from '@/types/auth'
import { getStorage, removeStorage, setStorage } from '@/utils/storage'

/**
 * 用户状态（登录态 / 角色 / 权限）
 *
 * 设计目标：
 * - token 持久化：刷新不丢失
 * - token 过期：能自动识别并清理（路由守卫/请求 401 都会触发）
 * - 角色与权限：用于动态路由过滤 + 按钮级权限指令 v-permission
 *
 * 说明：
 * - 当前 login() 使用 Mock 逻辑，真实项目只需要把 login 改成调用后端登录接口即可
 * - 权限 permissions 这里用“角色 -> 权限集合”的映射演示。真实项目建议由后端下发 permissions 列表
 */
const TOKEN_KEY = 'token'
const PROFILE_KEY = 'profile'
const EXPIRED_AT_KEY = 'expiredAt'

function now() {
  return Date.now()
}

/**
 * 过期判断：expiredAt <= 当前时间 即视为过期
 * - expiredAt 为空：也视为无效（避免出现“有 token 但缺失过期时间”导致的长期登录）
 */
function isExpired(expiredAt: number | null | undefined) {
  return !expiredAt || expiredAt <= now()
}

export const useUserStore = defineStore('user', () => {
  // 初始化时从 localStorage 还原（刷新不丢状态）
  const token = ref<string | null>(getStorage<string>(TOKEN_KEY))
  const profile = ref<UserProfile | null>(getStorage<UserProfile>(PROFILE_KEY))
  const expiredAt = ref<number | null>(getStorage<number>(EXPIRED_AT_KEY))

  // 是否处于“有效登录态”：token + profile + 未过期
  const isAuthed = computed(() => !!token.value && !!profile.value && !isExpired(expiredAt.value))
  const role = computed<UserRole | null>(() => profile.value?.role ?? null)

  /**
   * 按钮级权限集合（演示版）
   * - admin：具备删除商品、查看日志等敏感权限
   * - operator：不具备删除/日志权限
   *
   * 为什么做成 computed：
   * - profile/role 改变时自动刷新
   * - 搭配 v-permission 指令做到“组件级/按钮级”动态显隐
   */
  const permissions = computed<string[]>(() => {
    const r = role.value
    if (r === 'admin')
      return ['goods:create', 'goods:edit', 'goods:delete', 'goods:batch', 'logs:view']
    if (r === 'operator') return ['goods:create', 'goods:edit', 'goods:batch']
    return []
  })

  /**
   * 写入并持久化登录态。
   * 注意：token/profile/expiredAt 需要保持一致性，避免出现“token 有但 profile 没有”的半登录态。
   */
  function persistSession(payload: LoginResponse) {
    token.value = payload.token
    profile.value = payload.profile
    expiredAt.value = payload.expiredAt

    setStorage(TOKEN_KEY, payload.token)
    setStorage(PROFILE_KEY, payload.profile)
    setStorage(EXPIRED_AT_KEY, payload.expiredAt)
  }

  /**
   * 清空登录态（内存 + localStorage）。
   * - 路由守卫检测过期时会调用
   * - http.ts 收到 401 时也会调用（后端认定 token 无效）
   */
  function clearSession() {
    token.value = null
    profile.value = null
    expiredAt.value = null
    removeStorage(TOKEN_KEY)
    removeStorage(PROFILE_KEY)
    removeStorage(EXPIRED_AT_KEY)
  }

  async function login(req: LoginRequest) {
    /**
     * Mock 登录：
     * - username 包含 admin -> 管理员；否则 -> 运营
     * - 过期时间固定 2 小时
     *
     * 真实项目替换点：
     * - const payload = await http.post<LoginResponse>('/auth/login', req)
     * - persistSession(payload)
     */
    const role: UserRole = req.username.includes('admin') ? 'admin' : 'operator'
    const payload: LoginResponse = {
      token: `mock-${role}-${Math.random().toString(16).slice(2)}`,
      expiredAt: now() + 2 * 60 * 60 * 1000,
      profile: { id: 'u_1', name: role === 'admin' ? '管理员' : '运营', role },
    }
    persistSession(payload)
  }

  /**
   * 主动退出：直接清空 session。
   * - 如果你需要“通知服务端注销”，可以在这里补一个 logout API
   */
  function logout() {
    clearSession()
  }

  /**
   * 校验当前登录态是否仍有效。
   * - 返回 true：有效
   * - 返回 false：无效（并已清理本地登录态）
   *
   * 这个函数被路由守卫频繁调用，所以要做到：
   * - 逻辑足够快（纯内存判断）
   * - 副作用明确（只在无效时清理）
   */
  function ensureValidSession() {
    if (!token.value || !profile.value || isExpired(expiredAt.value)) {
      clearSession()
      return false
    }
    return true
  }

  return {
    token,
    profile,
    expiredAt,
    isAuthed,
    role,
    permissions,
    login,
    logout,
    ensureValidSession,
  }
})
