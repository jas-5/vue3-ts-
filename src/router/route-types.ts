import type { RouteRecordRaw } from 'vue-router'
import type { UserRole } from '@/types/auth'

export interface AppRouteMeta extends Record<PropertyKey, unknown> {
  title: string
  icon?: string
  hidden?: boolean
  roles?: UserRole[]
  keepAlive?: boolean
  permissions?: string[]
}

export type AppRouteRecordRaw = Omit<RouteRecordRaw, 'meta' | 'children'> & {
  meta: AppRouteMeta
  children?: AppRouteRecordRaw[]
}
