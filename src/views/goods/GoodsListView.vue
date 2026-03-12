<script setup lang="ts">
import { computed, ref } from 'vue'
import { RecycleScroller } from 'vue-virtual-scroller'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useGoodsStore } from '@/stores/goods'
import { useLoggerStore } from '@/stores/logger'
import type { GoodsItem } from '@/types/goods'

const router = useRouter()
const goodsStore = useGoodsStore()
const logger = useLoggerStore()

const scrollerRef = ref<InstanceType<typeof RecycleScroller> | null>(null)

const filtered = computed(() => goodsStore.filteredGoods as GoodsItem[])
const selectedSet = computed(() => new Set(goodsStore.selectedIds))

function asGoods(x: unknown) {
  return x as GoodsItem
}

function isSelected(id: string) {
  return selectedSet.value.has(id)
}

function toggleSelect(id: string, checked: boolean) {
  const next = new Set(goodsStore.selectedIds)
  if (checked) next.add(id)
  else next.delete(id)
  goodsStore.setSelected(Array.from(next))
}

const allChecked = computed(() => {
  const list = filtered.value
  if (list.length === 0) return false
  return list.every((g) => selectedSet.value.has(g.id))
})

const indeterminate = computed(() => {
  const list = filtered.value
  if (list.length === 0) return false
  const hit = list.filter((g) => selectedSet.value.has(g.id)).length
  return hit > 0 && hit < list.length
})

function toggleSelectAll(checked: boolean) {
  if (!checked) return goodsStore.clearSelected()
  goodsStore.setSelected(filtered.value.map((g) => g.id))
}

async function onBatch(status: 'on' | 'off') {
  if (goodsStore.selectedIds.length === 0) return ElMessage.warning('请先勾选商品')
  goodsStore.toggleStatus(goodsStore.selectedIds, status)
  logger.push(
    'goods:batch',
    `批量${status === 'on' ? '上架' : '下架'} ${goodsStore.selectedIds.length} 个商品`,
  )
  ElMessage.success(status === 'on' ? '已批量上架' : '已批量下架')
}

async function onBatchDelete() {
  if (goodsStore.selectedIds.length === 0) return ElMessage.warning('请先勾选商品')
  await ElMessageBox.confirm(
    `确认删除选中的 ${goodsStore.selectedIds.length} 个商品？`,
    '危险操作',
    {
      type: 'warning',
    },
  )
  goodsStore.removeGoods(goodsStore.selectedIds)
  logger.push('goods:delete', `批量删除 ${goodsStore.selectedIds.length} 个商品`)
  ElMessage.success('已删除')
}

function onReset() {
  goodsStore.resetFilters()
  goodsStore.clearSelected()
  scrollerRef.value?.scrollToItem?.(0)
}

function onToggleStatus(id: string, next: 'on' | 'off') {
  goodsStore.toggleStatus([id], next)
  logger.push('goods:status', `${next === 'on' ? '上架' : '下架'} 商品 ${id}`)
}

function onDeleteOne(id: string) {
  goodsStore.removeGoods([id])
  logger.push('goods:delete', `删除商品 ${id}`)
}
</script>

<template>
  <div class="page">
    <el-card class="card">
      <template #header>
        <div class="header">
          <div class="title">商品列表</div>
          <div class="actions">
            <el-button type="primary" @click="router.push('/goods/create')">新增商品</el-button>
          </div>
        </div>
      </template>

      <el-form :inline="true" label-width="72px" class="filters">
        <el-form-item label="关键词">
          <el-input v-model="goodsStore.filters.keyword" placeholder="标题/ID 模糊搜索" clearable />
        </el-form-item>
        <el-form-item label="分类">
          <el-select
            v-model="goodsStore.filters.category"
            clearable
            placeholder="全部分类"
            style="width: 140px"
          >
            <el-option v-for="c in goodsStore.categories" :key="c" :value="c" :label="c" />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select
            v-model="goodsStore.filters.status"
            clearable
            placeholder="全部状态"
            style="width: 140px"
          >
            <el-option value="on" label="上架" />
            <el-option value="off" label="下架" />
          </el-select>
        </el-form-item>
        <el-form-item label="价格">
          <el-input-number
            v-model="goodsStore.filters.priceMin"
            :min="0"
            controls-position="right"
          />
          <span class="range">-</span>
          <el-input-number
            v-model="goodsStore.filters.priceMax"
            :min="0"
            controls-position="right"
          />
        </el-form-item>
        <el-form-item label="库存">
          <el-input-number
            v-model="goodsStore.filters.stockMin"
            :min="0"
            controls-position="right"
          />
          <span class="range">-</span>
          <el-input-number
            v-model="goodsStore.filters.stockMax"
            :min="0"
            controls-position="right"
          />
        </el-form-item>
        <el-form-item>
          <el-button @click="onReset">重置</el-button>
        </el-form-item>
      </el-form>

      <div class="batch">
        <el-checkbox
          :indeterminate="indeterminate"
          :model-value="allChecked"
          @change="(v: unknown) => toggleSelectAll(Boolean(v))"
        >
          全选（当前筛选 {{ filtered.length }} 条）
        </el-checkbox>
        <div class="batch__btns">
          <el-button @click="onBatch('on')">批量上架</el-button>
          <el-button @click="onBatch('off')">批量下架</el-button>
          <el-button v-permission="'goods:delete'" type="danger" plain @click="onBatchDelete">
            批量删除
          </el-button>
        </div>
      </div>

      <div class="list">
        <RecycleScroller
          ref="scrollerRef"
          :items="filtered"
          :item-size="84"
          key-field="id"
          class="scroller"
          page-mode
        >
          <template #default="{ item }">
            <div class="row">
              <el-checkbox
                :model-value="isSelected(asGoods(item).id)"
                @change="(v: unknown) => toggleSelect(asGoods(item).id, Boolean(v))"
              />
              <div class="row__main">
                <div class="row__title">
                  <span class="name">{{ asGoods(item).title }}</span>
                  <el-tag size="small" :type="asGoods(item).status === 'on' ? 'success' : 'info'">
                    {{ asGoods(item).status === 'on' ? '上架' : '下架' }}
                  </el-tag>
                  <span class="meta">ID：{{ asGoods(item).id }}</span>
                </div>
                <div class="row__sub">
                  <span>分类：{{ asGoods(item).category }}</span>
                  <span>价格：¥{{ asGoods(item).price.toFixed(2) }}</span>
                  <span>库存：{{ asGoods(item).stock }}</span>
                  <span>更新：{{ dayjs(asGoods(item).updatedAt).format('YYYY-MM-DD HH:mm') }}</span>
                </div>
              </div>

              <div class="row__ops">
                <el-button size="small" @click="router.push(`/goods/edit/${asGoods(item).id}`)">
                  编辑
                </el-button>
                <el-button
                  size="small"
                  @click="
                    onToggleStatus(asGoods(item).id, asGoods(item).status === 'on' ? 'off' : 'on')
                  "
                >
                  {{ asGoods(item).status === 'on' ? '下架' : '上架' }}
                </el-button>
                <el-button
                  v-permission="'goods:delete'"
                  size="small"
                  type="danger"
                  plain
                  @click="onDeleteOne(asGoods(item).id)"
                >
                  删除
                </el-button>
              </div>
            </div>
          </template>
        </RecycleScroller>
      </div>
    </el-card>
  </div>
</template>

<style scoped>
.page {
  display: grid;
  gap: 12px;
}
.card :deep(.el-card__header) {
  padding: 14px 16px;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.title {
  font-weight: 700;
}
.filters {
  padding: 10px 6px 0;
}
.range {
  display: inline-block;
  padding: 0 8px;
  color: #94a3b8;
}
.batch {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 6px 0;
  border-top: 1px dashed #eef0f4;
}
.batch__btns {
  display: inline-flex;
  gap: 8px;
}
.list {
  margin-top: 8px;
}
.row {
  display: grid;
  grid-template-columns: 28px 1fr auto;
  gap: 12px;
  align-items: center;
  padding: 10px 10px;
  border-radius: 12px;
  border: 1px solid #eef0f4;
  background: #fff;
  margin-bottom: 10px;
}
.row__title {
  display: flex;
  align-items: center;
  gap: 10px;
}
.name {
  font-weight: 600;
  color: #0f172a;
}
.meta {
  font-size: 12px;
  color: #64748b;
}
.row__sub {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 12px;
  color: #475569;
}
.row__ops {
  display: inline-flex;
  gap: 8px;
}
</style>
