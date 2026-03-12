import type { AppRouteRecordRaw } from '@/router/route-types'

export const LOGIN_PATH = '/login'
export const ROOT_PATH = '/'

export const constantRoutes: AppRouteRecordRaw[] = [
  {
    path: LOGIN_PATH,
    name: 'Login',
    component: () => import('@/views/login/LoginView.vue'),
    meta: { title: '登录', hidden: true },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('@/views/system/NotFoundView.vue'),
    meta: { title: '404', hidden: true },
  },
]

export const asyncRoutes: AppRouteRecordRaw[] = [
  {
    path: '/',
    name: 'Root',
    component: () => import('@/layouts/AdminLayout.vue'),
    redirect: '/dashboard',
    meta: { title: '后台', hidden: true },
    children: [
      {
        path: 'dashboard',
        name: 'Dashboard',
        component: () => import('@/views/dashboard/DashboardView.vue'),
        meta: {
          title: '数据看板',
          icon: 'DataLine',
          keepAlive: true,
          roles: ['admin', 'operator'],
        },
      },
      {
        path: 'goods',
        name: 'Goods',
        redirect: '/goods/list',
        meta: { title: '商品管理', icon: 'Goods', roles: ['admin', 'operator'] },
        children: [
          {
            path: 'list',
            name: 'GoodsList',
            component: () => import('@/views/goods/GoodsListView.vue'),
            meta: { title: '商品列表', keepAlive: true, roles: ['admin', 'operator'] },
          },
          {
            path: 'create',
            name: 'GoodsCreate',
            component: () => import('@/views/goods/GoodsEditView.vue'),
            meta: {
              title: '新增商品',
              roles: ['admin', 'operator'],
              permissions: ['goods:create'],
              hidden: true,
            },
          },
          {
            path: 'edit/:id',
            name: 'GoodsEdit',
            component: () => import('@/views/goods/GoodsEditView.vue'),
            meta: {
              title: '编辑商品',
              roles: ['admin', 'operator'],
              permissions: ['goods:edit'],
              hidden: true,
            },
          },
        ],
      },
      {
        path: 'logs',
        name: 'Logs',
        component: () => import('@/views/logger/LoggerAnalyticsView.vue'),
        meta: { title: '操作日志分析', icon: 'Document', roles: ['admin'] },
      },
    ],
  },
]
