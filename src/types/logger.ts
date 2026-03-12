export type OperationType =
  | 'login'
  | 'logout'
  | 'goods:create'
  | 'goods:edit'
  | 'goods:delete'
  | 'goods:status'
  | 'goods:batch'
  | 'route:view'

export interface OperationLogItem {
  id: string
  type: OperationType
  content: string
  operatorName: string
  operatorId: string
  ip: string
  createdAt: number
}
