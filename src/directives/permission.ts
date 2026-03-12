import type { App, Directive } from 'vue'
import { useUserStore } from '@/stores/user'

/**
 * v-permission 指令：按钮/组件级权限控制
 *
 * 用法：
 * - <el-button v-permission="'goods:delete'">删除</el-button>
 * - <el-button v-permission="['goods:edit','goods:batch']">...</el-button>
 *
 * 行为：
 * - mounted 时读取当前用户 permissions
 * - 若不满足权限：直接把元素从 DOM 移除（不是 disabled）
 *
 * 为什么选择“移除”而不是“禁用”：
 * - 后台常见策略：无权限就不显示入口，避免误导与无效点击
 * - 如果你需要灰置展示，可把 el.remove() 改为 el.setAttribute('disabled','true') 等
 *
 * 安全提醒：
 * - 前端权限控制只能提升体验，不能替代后端鉴权（后端仍必须校验权限）
 */
const permissionDirective: Directive<HTMLElement, string | string[]> = {
  mounted(el, binding) {
    const user = useUserStore()
    const need = Array.isArray(binding.value) ? binding.value : [binding.value]
    const ok = need.every((p) => user.permissions.includes(p))
    if (!ok) el.remove()
  },
}

/**
 * 在 main.ts 调用一次即可全局注册。
 */
export function setupPermissionDirective(app: App) {
  app.directive('permission', permissionDirective)
}
