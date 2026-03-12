<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts'
import dayjs from 'dayjs'
import { useUserStore } from '@/stores/user'
import { useGoodsStore } from '@/stores/goods'

const user = useUserStore()
const goodsStore = useGoodsStore()
const roleLabel = computed(() => (user.role === 'admin' ? '管理员' : '运营'))

const trendRef = ref<HTMLDivElement | null>(null)
const pieRef = ref<HTMLDivElement | null>(null)
const stockRef = ref<HTMLDivElement | null>(null)

let trend: echarts.ECharts | null = null
let pie: echarts.ECharts | null = null
let stock: echarts.ECharts | null = null

function buildTrend() {
  const days = Array.from({ length: 14 }, (_, i) => dayjs().subtract(13 - i, 'day'))
  const x = days.map((d) => d.format('MM-DD'))
  const y = days.map(
    (_d, i) => 120 + Math.round(Math.sin(i / 2) * 40) + Math.round(Math.random() * 30),
  )
  return {
    grid: { left: 28, right: 16, top: 28, bottom: 28, containLabel: true },
    xAxis: { type: 'category', data: x, axisLabel: { color: '#64748b' } },
    yAxis: { type: 'value', axisLabel: { color: '#64748b' } },
    tooltip: { trigger: 'axis' },
    series: [
      {
        type: 'line',
        data: y,
        smooth: true,
        symbol: 'circle',
        symbolSize: 6,
        lineStyle: { width: 3, color: '#4f46e5' },
        areaStyle: { color: 'rgba(79,70,229,0.14)' },
      },
    ],
  }
}

function buildCategoryPie() {
  const counts = new Map<string, number>()
  for (const g of goodsStore.goods) counts.set(g.category, (counts.get(g.category) ?? 0) + 1)
  const data = Array.from(counts.entries()).map(([name, value]) => ({ name, value }))
  return {
    tooltip: { trigger: 'item' },
    series: [
      {
        type: 'pie',
        radius: ['45%', '70%'],
        data,
        label: { color: '#334155' },
      },
    ],
  }
}

function buildStockWarn() {
  const low = goodsStore.goods
    .slice()
    .sort((a, b) => a.stock - b.stock)
    .slice(0, 8)
  return {
    grid: { left: 28, right: 16, top: 28, bottom: 28, containLabel: true },
    xAxis: { type: 'category', data: low.map((g) => g.id), axisLabel: { color: '#64748b' } },
    yAxis: { type: 'value', axisLabel: { color: '#64748b' } },
    tooltip: { trigger: 'axis' },
    series: [
      {
        type: 'bar',
        data: low.map((g) => g.stock),
        itemStyle: { color: '#f97316' },
        barMaxWidth: 22,
      },
    ],
  }
}

async function render() {
  await nextTick()
  if (trendRef.value && !trend) trend = echarts.init(trendRef.value)
  if (pieRef.value && !pie) pie = echarts.init(pieRef.value)
  if (stockRef.value && !stock) stock = echarts.init(stockRef.value)
  trend?.setOption(buildTrend(), { notMerge: true })
  pie?.setOption(buildCategoryPie(), { notMerge: true })
  stock?.setOption(buildStockWarn(), { notMerge: true })
  trend?.resize()
  pie?.resize()
  stock?.resize()
}

watch(
  () => goodsStore.goods.length,
  () => render(),
)

onMounted(() => {
  render()
  const onResize = () => {
    trend?.resize()
    pie?.resize()
    stock?.resize()
  }
  window.addEventListener('resize', onResize)
  onBeforeUnmount(() => window.removeEventListener('resize', onResize))
})

onBeforeUnmount(() => {
  trend?.dispose()
  pie?.dispose()
  stock?.dispose()
  trend = null
  pie = null
  stock = null
})
</script>

<template>
  <div class="page">
    <el-card>
      <template #header>
        <div class="header">
          <span class="title">数据看板</span>
          <span class="role">当前角色：{{ roleLabel }}</span>
        </div>
      </template>

      <div class="kpis">
        <div class="kpi">
          <div class="kpi__label">商品总数</div>
          <div class="kpi__value">{{ goodsStore.goods.length }}</div>
        </div>
        <div class="kpi">
          <div class="kpi__label">上架商品</div>
          <div class="kpi__value">
            {{ goodsStore.goods.filter((g) => g.status === 'on').length }}
          </div>
        </div>
        <div class="kpi">
          <div class="kpi__label">库存预警（≤10）</div>
          <div class="kpi__value warn">
            {{ goodsStore.goods.filter((g) => g.stock <= 10).length }}
          </div>
        </div>
      </div>
    </el-card>

    <div class="grid">
      <el-card>
        <template #header>销量趋势（Mock）</template>
        <div ref="trendRef" class="chart" />
      </el-card>
      <el-card>
        <template #header>分类占比</template>
        <div ref="pieRef" class="chart" />
      </el-card>
      <el-card class="span2">
        <template #header>库存预警 Top8</template>
        <div ref="stockRef" class="chart" />
      </el-card>
    </div>
  </div>
</template>

<style scoped>
.page {
  display: grid;
  gap: 12px;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.title {
  font-weight: 800;
  color: #0f172a;
}
.role {
  color: #64748b;
  font-size: 12px;
}
.kpis {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}
.kpi {
  border: 1px solid #eef0f4;
  border-radius: 14px;
  padding: 12px;
  background: #fff;
}
.kpi__label {
  color: #64748b;
  font-size: 12px;
}
.kpi__value {
  margin-top: 6px;
  font-size: 22px;
  font-weight: 800;
  color: #0f172a;
}
.kpi__value.warn {
  color: #ea580c;
}
.grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}
.span2 {
  grid-column: span 2;
}
.chart {
  height: 320px;
}
@media (max-width: 1100px) {
  .kpis {
    grid-template-columns: 1fr;
  }
  .grid {
    grid-template-columns: 1fr;
  }
  .span2 {
    grid-column: auto;
  }
}
</style>
