import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import NProgress from 'nprogress'
import { useUserStore } from '@/stores/user'
import { useLoggerStore } from '@/stores/logger'
import { asyncRoutes, constantRoutes, LOGIN_PATH } from '@/router/routes'
import type { AppRouteRecordRaw } from '@/router/route-types'

/**
 * 路由模块（鉴权 + 动态路由 + 访问日志）
 *
 * 目标：
 * - 登录态校验：无 token / token 过期 -> 强制跳转登录页，并携带 redirect 方便回跳
 * - 动态路由：根据角色过滤 asyncRoutes，只把“允许访问”的路由注入到 Router 实例
 * - 体验：页面切换显示 NProgress（真实后台常见）
 * - 可观测：每次访问页面写入操作日志（用于后续热力图/审计）
 *
 * 注意：
 * - 这里的动态路由仅按角色过滤（roles）。如果你还要做“按钮级权限”，建议用指令 v-permission
 * - 动态 addRoute 只做一次（isDynamicRoutesAdded），避免重复注入导致菜单/匹配异常
 */
NProgress.configure({ showSpinner: false, trickleSpeed: 120 })

/**
 * 判断某条路由是否允许当前角色访问。
 * - route.meta.roles 不配置：默认所有登录用户可访问
 * - role 为空：视为未登录/无角色，不允许访问受限路由
 */
function hasRole(route: AppRouteRecordRaw, role: string | null) {
  const roles = route.meta.roles
  if (!roles || roles.length === 0) return true
  if (!role) return false
  return roles.includes(role as never)
}

/**
 * 递归过滤异步路由树（只保留当前角色可见的部分），并转成 vue-router 的 RouteRecordRaw。
 *
 * 为什么不直接把 AppRouteRecordRaw 强转？
 * - vue-router 的 RouteRecordRaw 是联合类型（单视图/多视图/redirect 等），TS 对“可能是 redirect”
 *   的分支有更严格的约束。这里用 Partial 逐字段组装，避免类型误判导致的编译错误。
 */
function filterAsyncRoutes(routes: AppRouteRecordRaw[], role: string | null): RouteRecordRaw[] {
  return routes
    .filter((r) => hasRole(r, role))
    .map((r) => {
      const out: Partial<RouteRecordRaw> = {
        path: r.path,
        name: r.name,
        meta: r.meta,
      }
      if (r.component) out.component = r.component
      if (r.redirect) out.redirect = r.redirect
      if (r.children) out.children = filterAsyncRoutes(r.children, role)
      return out as RouteRecordRaw
    })
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  // constantRoutes：任何情况下都存在（如 login / 404）。真正的业务菜单通过 addRoute 动态注入。
  routes: [...(constantRoutes as unknown as RouteRecordRaw[])],
})

/**
 * 动态路由是否已注入。
 * - 刷新页面后会回到 false（内存变量），但 beforeEach 会重新注入一次，符合预期。
 */
let isDynamicRoutesAdded = false

router.beforeEach(async (to) => {
  NProgress.start()
  const user = useUserStore()

  // 1) 访问登录页：如果登录态仍有效，直接回到后台首页，避免重复登录
  if (to.path === LOGIN_PATH) {
    if (user.ensureValidSession()) return { path: '/' }
    return true
  }

  // 2) 非登录页：先校验登录态（token + profile + 未过期）
  //    - 失效时会自动清理本地 session，并跳转到登录页
  if (!user.ensureValidSession()) {
    return { path: LOGIN_PATH, query: { redirect: to.fullPath } }
  }

  // 3) 第一次通过鉴权后，按角色注入动态路由（只注入一次）
  if (!isDynamicRoutesAdded) {
    const filtered = filterAsyncRoutes(asyncRoutes, user.role)
    filtered.forEach((r) => router.addRoute(r))
    isDynamicRoutesAdded = true
    // 关键：addRoute 后需要“重新进入”当前路由，才能触发新的匹配
    return to.fullPath
  }

  return true
})

router.afterEach((to) => {
  // 记录访问行为，用于“操作热力图/高频操作”分析。
  // 这里记录的是“路由访问”，业务动作（新增/删除）在各业务页面里记录。
  if (to.path !== LOGIN_PATH) {
    const logger = useLoggerStore()
    const title = (to.meta?.title as string | undefined) ?? String(to.name ?? to.path)
    logger.push('route:view', `访问页面：${title}`)
  }
  NProgress.done()
})

export default router
