<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { asyncRoutes } from '@/router/routes'
import type { AppRouteRecordRaw } from '@/router/route-types'
import { useUserStore } from '@/stores/user'
import { useLoggerStore } from '@/stores/logger'
import { ElMessageBox } from 'element-plus'
import { DataLine, Document, Expand, Fold, Goods as GoodsIcon, User } from '@element-plus/icons-vue'

/**
 * 后台通用布局（侧边栏 + 顶栏 + 面包屑 + 内容区）
 *
 * 设计目标（贴合中厂后台常见形态）：
 * - 左侧菜单：基于路由 meta 生成，且按角色过滤（动态路由一致性）
 * - 顶栏：折叠菜单、面包屑导航、用户信息与退出
 * - 自适应：collapsed 时侧栏变窄，给内容更多空间
 *
 * 注意：
 * - 菜单数据源来自 asyncRoutes（静态配置），而路由真实可访问集合来自 router.addRoute。
 *   这里再次做 allowed/visible 过滤，保证 UI 与权限一致。
 */
const router = useRouter()
const route = useRoute()
const user = useUserStore()
const logger = useLoggerStore()

const collapsed = ref(false)

// iconMap：把路由 meta.icon 的字符串映射到具体图标组件（便于路由配置解耦 UI）
const iconMap = {
  DataLine,
  Document,
  Goods: GoodsIcon,
  User,
} as const

/**
 * 角色级可见性判断：
 * - meta.roles 不配置：默认可见
 * - 配置了 roles：必须命中当前 user.role
 */
function allowed(route: AppRouteRecordRaw) {
  const roles = route.meta.roles
  if (!roles || roles.length === 0) return true
  return !!user.role && roles.includes(user.role)
}

/**
 * 菜单可见性判断：
 * - meta.hidden：不出现在菜单里（通常用于详情页/编辑页等“从列表入口进入”的页面）
 */
function visible(route: AppRouteRecordRaw) {
  return !route.meta.hidden
}

function buildMenuChildren(routes: AppRouteRecordRaw[]): AppRouteRecordRaw[] {
  /**
   * 构建菜单树：
   * 1) 先按 allowed 过滤
   * 2) 递归处理 children
   * 3) 再按 visible 过滤（如果父菜单自身可见但子菜单全 hidden，则整个父菜单隐藏）
   */
  return routes
    .filter((r) => allowed(r))
    .map((r) => ({
      ...r,
      children: r.children ? buildMenuChildren(r.children) : undefined,
    }))
    .filter((r) => {
      if (!visible(r)) return false
      if (!r.children || r.children.length === 0) return true
      return r.children.some((c) => visible(c))
    })
}

const menuTree = computed(() => {
  const root = asyncRoutes.find((r) => r.path === '/')
  return root?.children ? buildMenuChildren(root.children) : []
})

const activeMenu = computed(() => {
  const p = route.path
  // “编辑/新增”页面不在菜单里时，用列表页高亮更符合用户预期
  if (p.startsWith('/goods/')) return '/goods/list'
  return p
})

async function onLogout() {
  // 后台退出通常需要二次确认，避免误触
  await ElMessageBox.confirm('确认退出登录？', '提示', { type: 'warning' })
  logger.push('logout', '退出登录')
  user.logout()
  await router.replace('/login')
}
</script>

<template>
  <el-container class="layout">
    <el-aside :width="collapsed ? '64px' : '220px'" class="aside">
      <div class="brand">
        <span class="brand__logo">G</span>
        <span v-if="!collapsed" class="brand__text">商品精细化后台</span>
      </div>

      <el-menu :default-active="activeMenu" router :collapse="collapsed" class="menu">
        <template v-for="r in menuTree" :key="r.path">
          <el-sub-menu
            v-if="r.children && r.children.length"
            :index="`/${r.path}`.replace('//', '/')"
          >
            <template #title>
              <el-icon v-if="r.meta.icon && iconMap[r.meta.icon as keyof typeof iconMap]">
                <component :is="iconMap[r.meta.icon as keyof typeof iconMap]" />
              </el-icon>
              <span>{{ r.meta.title }}</span>
            </template>

            <el-menu-item
              v-for="c in r.children.filter((x) => !x.meta.hidden)"
              :key="c.path"
              :index="`/${r.path}/${c.path}`.replace('//', '/')"
            >
              {{ c.meta.title }}
            </el-menu-item>
          </el-sub-menu>

          <el-menu-item v-else :index="`/${r.path}`.replace('//', '/')">
            <el-icon v-if="r.meta.icon && iconMap[r.meta.icon as keyof typeof iconMap]">
              <component :is="iconMap[r.meta.icon as keyof typeof iconMap]" />
            </el-icon>
            <span>{{ r.meta.title }}</span>
          </el-menu-item>
        </template>
      </el-menu>
    </el-aside>

    <el-container>
      <el-header class="header">
        <el-button text class="collapse" @click="collapsed = !collapsed">
          <el-icon><component :is="collapsed ? Expand : Fold" /></el-icon>
        </el-button>

        <el-breadcrumb separator="/" class="breadcrumb">
          <el-breadcrumb-item v-for="m in route.matched" :key="m.path">
            {{ m.meta?.title ?? m.name }}
          </el-breadcrumb-item>
        </el-breadcrumb>

        <div class="header__right">
          <span class="user">
            <el-icon><User /></el-icon>
            {{ user.profile?.name }}（{{ user.profile?.role }}）
          </span>
          <el-button type="danger" plain @click="onLogout">退出</el-button>
        </div>
      </el-header>

      <el-main class="main">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<style scoped>
.layout {
  height: 100vh;
  background: #f6f7fb;
}
.aside {
  background: #0f172a;
  color: #e2e8f0;
  display: flex;
  flex-direction: column;
}
.brand {
  height: 56px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 14px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}
.brand__logo {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  background: rgba(99, 102, 241, 0.28);
  color: #c7d2fe;
  font-weight: 700;
}
.brand__text {
  font-weight: 600;
  letter-spacing: 0.2px;
}
.menu {
  flex: 1;
  border-right: 0;
  background: transparent;
}
.header {
  height: 56px;
  display: flex;
  align-items: center;
  gap: 10px;
  background: #ffffff;
  border-bottom: 1px solid #eef0f4;
}
.breadcrumb {
  flex: 1;
}
.header__right {
  display: flex;
  align-items: center;
  gap: 12px;
}
.user {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #334155;
}
.main {
  padding: 16px;
}
</style>
