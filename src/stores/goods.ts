import { computed, reactive, ref } from 'vue'
import { defineStore } from 'pinia'
import type { GoodsItem, GoodsStatus } from '@/types/goods'
import dayjs from 'dayjs'

function rand(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

const CATEGORIES = ['女装', '男装', '数码', '家居', '美妆', '母婴', '运动', '食品']

function mockGoods(count = 1200): GoodsItem[] {
  const list: GoodsItem[] = []
  for (let i = 1; i <= count; i++) {
    const category = CATEGORIES[i % CATEGORIES.length]!
    const price = rand(29, 999) + 0.9
    const stock = rand(0, 500)
    const status: GoodsStatus = i % 3 === 0 ? 'off' : 'on'
    list.push({
      id: `g_${i}`,
      title: `${category} 商品 ${i}`,
      category,
      price,
      stock,
      status,
      updatedAt: dayjs().subtract(rand(0, 30), 'day').valueOf(),
    })
  }
  return list
}

export const useGoodsStore = defineStore('goods', () => {
  const goods = ref<GoodsItem[]>(mockGoods())
  const selectedIds = ref<string[]>([])

  const filters = reactive({
    keyword: '',
    category: '',
    status: '' as '' | GoodsStatus,
    priceMin: undefined as number | undefined,
    priceMax: undefined as number | undefined,
    stockMin: undefined as number | undefined,
    stockMax: undefined as number | undefined,
  })

  const filteredGoods = computed(() => {
    const kw = filters.keyword.trim().toLowerCase()
    return goods.value.filter((g) => {
      if (kw && !g.title.toLowerCase().includes(kw) && !g.id.toLowerCase().includes(kw))
        return false
      if (filters.category && g.category !== filters.category) return false
      if (filters.status && g.status !== filters.status) return false
      if (filters.priceMin != null && g.price < filters.priceMin) return false
      if (filters.priceMax != null && g.price > filters.priceMax) return false
      if (filters.stockMin != null && g.stock < filters.stockMin) return false
      if (filters.stockMax != null && g.stock > filters.stockMax) return false
      return true
    })
  })

  function toggleStatus(ids: string[], status: GoodsStatus) {
    const set = new Set(ids)
    goods.value = goods.value.map((g) =>
      set.has(g.id) ? { ...g, status, updatedAt: Date.now() } : g,
    )
  }

  function removeGoods(ids: string[]) {
    const set = new Set(ids)
    goods.value = goods.value.filter((g) => !set.has(g.id))
    selectedIds.value = selectedIds.value.filter((id) => !set.has(id))
  }

  function setSelected(ids: string[]) {
    selectedIds.value = ids
  }

  function clearSelected() {
    selectedIds.value = []
  }

  function resetFilters() {
    filters.keyword = ''
    filters.category = ''
    filters.status = ''
    filters.priceMin = undefined
    filters.priceMax = undefined
    filters.stockMin = undefined
    filters.stockMax = undefined
  }

  return {
    goods,
    filters,
    filteredGoods,
    selectedIds,
    setSelected,
    clearSelected,
    toggleStatus,
    removeGoods,
    resetFilters,
    categories: CATEGORIES,
  }
})
