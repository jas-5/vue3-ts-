export interface GoodsSpecSku {
  color: string
  size: string
  price: number | null
  stock: number | null
}

export interface GoodsSpecModel {
  colors: string[]
  sizes: string[]
  skus: GoodsSpecSku[]
}
