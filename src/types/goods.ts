export type GoodsStatus = 'on' | 'off'

export interface GoodsItem {
  id: string
  title: string
  category: string
  price: number
  stock: number
  status: GoodsStatus
  coverUrl?: string
  updatedAt: number
}
