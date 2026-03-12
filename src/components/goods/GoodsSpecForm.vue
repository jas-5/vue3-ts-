<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { ElMessage } from 'element-plus'
import type { GoodsSpecModel, GoodsSpecSku } from '@/types/goods-spec'

/**
 * GoodsSpecForm（核心差异化：多维度规格联动 + 校验）
 *
 * 场景：电商商品通常有多维规格（颜色/尺码/容量...），最终会形成 SKU 笛卡尔积组合。
 * 难点：用户在增删规格项时，SKU 表格需要“自动补齐/裁剪”，否则容易出现：
 * - 选了 A 颜色却仍显示 B 颜色的尺码行（数据错位）
 * - 删除规格后遗留旧 SKU 行，导致提交时混乱
 *
 * 本组件的策略：
 * - colors/sizes 作为“规格维度”
 * - skus 作为“组合结果”（颜色×尺码），由 watch 统一重建，保证一致性
 * - 对 price/stock 做前端校验（必填、非负、价格>0），并汇总展示错误列表
 *
 * 可扩展：
 * - 如果后续增加第三维（如“材质”），建议改为通用的“维度数组 -> 笛卡尔积”生成器
 */
const props = defineProps<{
  modelValue: GoodsSpecModel
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', v: GoodsSpecModel): void
}>()

// 仅用于新增输入框的临时状态（不写入 modelValue）
const form = reactive({
  newColor: '',
  newSize: '',
})

/**
 * 去重 + trim + 去空字符串
 * - 规格输入经常出现“前后空格”导致重复问题
 */
function uniq(arr: string[]) {
  return Array.from(new Set(arr.map((x) => x.trim()).filter(Boolean)))
}

function addColor() {
  const v = form.newColor.trim()
  if (!v) return
  if (props.modelValue.colors.includes(v)) return ElMessage.warning('颜色已存在')
  // 只更新 colors；skus 会在 watch 中根据新维度自动补齐
  emit('update:modelValue', { ...props.modelValue, colors: [...props.modelValue.colors, v] })
  form.newColor = ''
}

function addSize() {
  const v = form.newSize.trim()
  if (!v) return
  if (props.modelValue.sizes.includes(v)) return ElMessage.warning('尺码已存在')
  // 只更新 sizes；skus 会在 watch 中根据新维度自动补齐
  emit('update:modelValue', { ...props.modelValue, sizes: [...props.modelValue.sizes, v] })
  form.newSize = ''
}

function removeColor(color: string) {
  // 删除颜色：需要同时删除该颜色下所有 SKU 行（否则残留脏数据）
  const colors = props.modelValue.colors.filter((c) => c !== color)
  const skus = props.modelValue.skus.filter((s) => s.color !== color)
  emit('update:modelValue', { ...props.modelValue, colors, skus })
}

function removeSize(size: string) {
  // 删除尺码：需要同时删除该尺码下所有 SKU 行
  const sizes = props.modelValue.sizes.filter((s) => s !== size)
  const skus = props.modelValue.skus.filter((s) => s.size !== size)
  emit('update:modelValue', { ...props.modelValue, sizes, skus })
}

const specRelation = computed<Record<string, string[]>>(() => {
  // specRelation: { red: ['S','M'], blue:['L'] }
  // 说明：这是“由 skus 反推关系”的演示数据结构，便于你在面试中讲“规格关联关系如何存储”
  const map: Record<string, Set<string>> = {}
  for (const sku of props.modelValue.skus) {
    const set = map[sku.color] ?? new Set<string>()
    set.add(sku.size)
    map[sku.color] = set
  }
  const out: Record<string, string[]> = {}
  for (const [k, v] of Object.entries(map)) out[k] = Array.from(v)
  return out
})

/**
 * SKU 行唯一 key：用 “颜色@@尺码” 拼起来
 * - 只要颜色/尺码不允许包含 '@@'，就能保证唯一
 * - 真实项目可用更稳健的方式（如 JSON.stringify([color,size])）
 */
const skuKey = (s: Pick<GoodsSpecSku, 'color' | 'size'>) => `${s.color}@@${s.size}`

function rebuildSkus(nextColors: string[], nextSizes: string[]) {
  /**
   * 目标：基于 nextColors × nextSizes 生成完整 SKU 列表，同时尽量“保留旧数据”：
   * - 用户已经填过 price/stock 的组合不应该因为增删规格而丢失
   *
   * 做法：把旧 skus 放进 Map(key -> sku)，新组合生成时优先取旧值，否则给默认值
   */
  const keep = new Map<string, GoodsSpecSku>()
  props.modelValue.skus.forEach((s) => keep.set(skuKey(s), s))

  const skus: GoodsSpecSku[] = []
  for (const c of nextColors) {
    for (const s of nextSizes) {
      const key = `${c}@@${s}`
      skus.push(
        keep.get(key) ?? {
          color: c,
          size: s,
          price: null,
          stock: null,
        },
      )
    }
  }

  // 防止 watch 的 immediate + emit 造成不必要的更新/渲染：内容相同则不 emit
  const sameColors =
    nextColors.length === props.modelValue.colors.length &&
    nextColors.every((v, i) => v === props.modelValue.colors[i])
  const sameSizes =
    nextSizes.length === props.modelValue.sizes.length &&
    nextSizes.every((v, i) => v === props.modelValue.sizes[i])
  const sameSkus =
    skus.length === props.modelValue.skus.length &&
    skus.every((s, i) => {
      const cur = props.modelValue.skus[i]
      return (
        cur &&
        cur.color === s.color &&
        cur.size === s.size &&
        cur.price === s.price &&
        cur.stock === s.stock
      )
    })

  if (sameColors && sameSizes && sameSkus) return
  emit('update:modelValue', { colors: nextColors, sizes: nextSizes, skus })
}

watch(
  () => [props.modelValue.colors, props.modelValue.sizes] as const,
  ([colors, sizes]) => {
    const nextColors = uniq(colors)
    const nextSizes = uniq(sizes)
    // 规格联动：任意维度变化时，自动补齐/裁剪 SKU 组合，避免“选A颜色却显示B颜色尺码”
    rebuildSkus(nextColors, nextSizes)
  },
  { deep: true, immediate: true },
)

function setSku(sku: GoodsSpecSku, patch: Partial<GoodsSpecSku>) {
  // 单行更新：保持“不可变更新”风格，便于追踪变更、也更利于 Pinia/Vue 的变更检测
  const next = props.modelValue.skus.map((x) =>
    skuKey(x) === skuKey(sku) ? { ...x, ...patch } : x,
  )
  emit('update:modelValue', { ...props.modelValue, skus: next })
}

const errors = computed(() => {
  /**
   * 校验策略：
   * - stock：必填、且不可为负
   * - price：必填、且必须 > 0
   *
   * 为什么不直接依赖 el-form 的 rules：
   * - SKU 表格是动态二维数组，rules 写起来复杂且可读性差
   * - 这里用 computed 汇总错误，更适合“复杂业务表单”的展示与讲解
   */
  const list: string[] = []
  for (const sku of props.modelValue.skus) {
    if (sku.stock != null && sku.stock < 0) list.push(`${sku.color}/${sku.size} 库存不可为负`)
    if (sku.price != null && sku.price <= 0) list.push(`${sku.color}/${sku.size} 价格需大于0`)
    if (sku.price == null) list.push(`${sku.color}/${sku.size} 价格必填`)
    if (sku.stock == null) list.push(`${sku.color}/${sku.size} 库存必填`)
  }
  return Array.from(new Set(list))
})
</script>

<template>
  <el-card shadow="never">
    <template #header>
      <div style="display: flex; justify-content: space-between; align-items: center">
        <span>商品规格配置（颜色 × 尺码）</span>
        <span style="color: #64748b; font-size: 12px">
          规格关联：{{ Object.keys(specRelation).length }} 个颜色已建立关联
        </span>
      </div>
    </template>

    <div class="specs">
      <div class="spec">
        <div class="spec__title">颜色</div>
        <div class="spec__tags">
          <el-tag v-for="c in modelValue.colors" :key="c" closable @close="removeColor(c)">
            {{ c }}
          </el-tag>
        </div>
        <div class="spec__add">
          <el-input v-model="form.newColor" placeholder="新增颜色" @keyup.enter="addColor" />
          <el-button @click="addColor">添加</el-button>
        </div>
      </div>

      <div class="spec">
        <div class="spec__title">尺码</div>
        <div class="spec__tags">
          <el-tag
            v-for="s in modelValue.sizes"
            :key="s"
            closable
            type="info"
            @close="removeSize(s)"
          >
            {{ s }}
          </el-tag>
        </div>
        <div class="spec__add">
          <el-input v-model="form.newSize" placeholder="新增尺码" @keyup.enter="addSize" />
          <el-button @click="addSize">添加</el-button>
        </div>
      </div>
    </div>

    <el-alert
      v-if="errors.length"
      type="error"
      show-icon
      :closable="false"
      style="margin: 14px 0"
      title="规格校验未通过"
    >
      <template #default>
        <div style="display: grid; gap: 4px">
          <div v-for="e in errors.slice(0, 6)" :key="e">{{ e }}</div>
          <div v-if="errors.length > 6" style="color: #64748b">…共 {{ errors.length }} 条</div>
        </div>
      </template>
    </el-alert>

    <el-table :data="modelValue.skus" size="small" border>
      <el-table-column prop="color" label="颜色" width="120" />
      <el-table-column prop="size" label="尺码" width="120" />
      <el-table-column label="价格（元）" min-width="160">
        <template #default="{ row }">
          <el-input-number
            :model-value="row.price ?? undefined"
            :min="0"
            :precision="2"
            controls-position="right"
            @update:model-value="
              (v: number | null | undefined) => setSku(row, { price: v ?? null })
            "
          />
        </template>
      </el-table-column>
      <el-table-column label="库存" min-width="160">
        <template #default="{ row }">
          <el-input-number
            :model-value="row.stock ?? undefined"
            :min="0"
            :precision="0"
            controls-position="right"
            @update:model-value="
              (v: number | null | undefined) => setSku(row, { stock: v ?? null })
            "
          />
        </template>
      </el-table-column>
    </el-table>
  </el-card>
</template>

<style scoped>
.specs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}
.spec {
  border: 1px solid #eef0f4;
  border-radius: 12px;
  padding: 12px;
  background: #fff;
}
.spec__title {
  font-weight: 600;
  margin-bottom: 8px;
  color: #0f172a;
}
.spec__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  min-height: 32px;
}
.spec__add {
  margin-top: 10px;
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 8px;
}
@media (max-width: 960px) {
  .specs {
    grid-template-columns: 1fr;
  }
}
</style>
