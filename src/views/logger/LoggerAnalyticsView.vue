<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import dayjs from 'dayjs'
import * as echarts from 'echarts'
import { ElMessage } from 'element-plus'
import { useLoggerStore } from '@/stores/logger'
import type { OperationType } from '@/types/logger'

/**
 * 操作日志分析页（核心差异化：行为追溯 + 可视化分析 + 导出）
 *
 * 本页解决的问题：
 * - “发生过什么”：日志明细表（时间/操作者/IP/类型/内容）
 * - “哪里最频繁”：Top10 操作类型柱状图
 * - “什么时候最频繁”：按“周 × 小时”聚合的热力图（辅助定位高峰与流程痛点）
 * - “可交付/可沉淀”：一键导出（此项目用 CSV，Excel 可直接打开）
 *
 * 性能策略：
 * - 表格只渲染前 200 条，避免 DOM 过大导致卡顿
 * - 图表在 filtered 变化时重绘（watch + nextTick），并监听 resize
 */
const logger = useLoggerStore()

const filters = reactive({
  type: '' as '' | OperationType,
  keyword: '',
  operator: '',
  dateRange: [] as [Date, Date] | [],
})

/**
 * 过滤后的日志列表（所有图表与表格的数据源）
 * - keyword：匹配 content/type（演示）
 * - operator：匹配 operatorName/operatorId
 * - dateRange：按 createdAt 过滤
 */
const filtered = computed(() => {
  const kw = filters.keyword.trim()
  const op = filters.operator.trim()
  const [start, end] =
    Array.isArray(filters.dateRange) && filters.dateRange.length === 2 ? filters.dateRange : []
  return logger.logs.filter((l) => {
    if (filters.type && l.type !== filters.type) return false
    if (kw && !l.content.includes(kw) && !l.type.includes(kw)) return false
    if (op && !l.operatorName.includes(op) && !l.operatorId.includes(op)) return false
    if (start && l.createdAt < start.getTime()) return false
    if (end && l.createdAt > end.getTime()) return false
    return true
  })
})

const typeOptions: { label: string; value: OperationType }[] = [
  { label: '登录', value: 'login' },
  { label: '退出', value: 'logout' },
  { label: '新增商品', value: 'goods:create' },
  { label: '编辑商品', value: 'goods:edit' },
  { label: '删除商品', value: 'goods:delete' },
  { label: '上下架', value: 'goods:status' },
  { label: '批量操作', value: 'goods:batch' },
  { label: '访问页面', value: 'route:view' },
]

const chartTopRef = ref<HTMLDivElement | null>(null)
const chartHeatRef = ref<HTMLDivElement | null>(null)
let chartTop: echarts.ECharts | null = null
let chartHeat: echarts.ECharts | null = null

function buildTopOption() {
  // Top10：统计每种 type 出现次数，然后取前 10
  const counts = new Map<string, number>()
  for (const l of filtered.value) counts.set(l.type, (counts.get(l.type) ?? 0) + 1)
  const rows = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
  const x = rows.map((r) => r[0])
  const y = rows.map((r) => r[1])

  return {
    grid: { left: 28, right: 16, top: 28, bottom: 28, containLabel: true },
    xAxis: { type: 'value', axisLabel: { color: '#64748b' } },
    yAxis: { type: 'category', data: x, axisLabel: { color: '#334155' } },
    series: [
      {
        type: 'bar',
        data: y,
        itemStyle: { color: '#4f46e5' },
        barMaxWidth: 18,
      },
    ],
    tooltip: { trigger: 'axis' },
  }
}

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
type HeatParam = { data: [number, number, number]; name: string }

function buildHeatOption() {
  /**
   * 7 * 24 热力图：一周内各小时操作频次
   * - 横轴：小时（0-23）
   * - 纵轴：星期（周日-周六）
   * - 值：该时间格内操作次数
   *
   * 这种聚合方式适合做“运营行为节奏”分析：
   * - 哪些时段频繁操作？是否需要优化流程/权限/批量操作？
   */
  const matrix = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0))
  for (const l of filtered.value) {
    const d = new Date(l.createdAt)
    matrix[d.getDay()]![d.getHours()]! += 1
  }
  const data: Array<[number, number, number]> = []
  for (let day = 0; day < 7; day++) {
    for (let hour = 0; hour < 24; hour++) data.push([hour, day, matrix[day]![hour]!])
  }
  const max = Math.max(1, ...data.map((x) => x[2]))

  return {
    grid: { left: 48, right: 16, top: 28, bottom: 28, containLabel: true },
    xAxis: {
      type: 'category',
      data: Array.from({ length: 24 }, (_, i) => `${i}:00`),
      axisLabel: { color: '#64748b' },
    },
    yAxis: { type: 'category', data: WEEK, axisLabel: { color: '#334155' } },
    visualMap: {
      min: 0,
      max,
      calculable: false,
      orient: 'horizontal',
      left: 'center',
      bottom: 0,
      inRange: {
        color: ['#eef2ff', '#c7d2fe', '#818cf8', '#4f46e5', '#312e81'],
      },
    },
    series: [
      {
        name: '操作频次',
        type: 'heatmap',
        data,
        label: { show: false },
        emphasis: {
          itemStyle: { shadowBlur: 10, shadowColor: 'rgba(0,0,0,0.2)' },
        },
      },
    ],
    tooltip: {
      position: 'top',
      formatter: (p: unknown) => {
        const x = p as HeatParam
        return `${WEEK[x.data[1]]} ${x.name}：${x.data[2]} 次`
      },
    },
  }
}

async function renderCharts() {
  // nextTick：确保 DOM 已渲染出容器尺寸，否则 echarts.init 可能拿到 0 宽高
  await nextTick()
  if (chartTopRef.value && !chartTop) chartTop = echarts.init(chartTopRef.value)
  if (chartHeatRef.value && !chartHeat) chartHeat = echarts.init(chartHeatRef.value)
  chartTop?.setOption(buildTopOption(), { notMerge: true })
  chartHeat?.setOption(buildHeatOption(), { notMerge: true })
  chartTop?.resize()
  chartHeat?.resize()
}

watch(filtered, () => renderCharts(), { deep: true })

onMounted(() => {
  // 首次进入渲染一次；后续由 watch(filtered) 驱动
  renderCharts()
  const onResize = () => {
    chartTop?.resize()
    chartHeat?.resize()
  }
  window.addEventListener('resize', onResize)
  onBeforeUnmount(() => window.removeEventListener('resize', onResize))
})

onBeforeUnmount(() => {
  chartTop?.dispose()
  chartHeat?.dispose()
  chartTop = null
  chartHeat = null
})

function exportExcel() {
  if (filtered.value.length === 0) return ElMessage.warning('没有可导出的数据')
  /**
   * 导出策略：CSV（可直接用 Excel 打开）
   *
   * 为什么不用 xlsx：
   * - xlsx（SheetJS）在 npm audit 中存在高危漏洞且“无修复版本”
   * - 这里的场景只是“导出日志明细”，CSV 足够且依赖最少
   *
   * CSV 转义规则（简单且有效）：
   * - 所有字段用双引号包裹
   * - 字段内出现双引号时，替换为两个双引号（RFC 4180）
   */
  const headers = ['时间', '操作人', '用户ID', 'IP', '类型', '内容']
  const lines = [
    headers.join(','),
    ...filtered.value.map((l) =>
      [
        dayjs(l.createdAt).format('YYYY-MM-DD HH:mm:ss'),
        l.operatorName,
        l.operatorId,
        l.ip,
        l.type,
        l.content,
      ]
        .map((v) => {
          const s = String(v ?? '')
          const escaped = s.replace(/"/g, '""')
          return `"${escaped}"`
        })
        .join(','),
    ),
  ]
  const csv = lines.join('\r\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `操作日志_${dayjs().format('YYYYMMDD_HHmmss')}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <div class="page">
    <el-card>
      <template #header>
        <div class="header">
          <div>
            <div class="title">操作日志分析</div>
            <div class="sub">支持按时间/类型筛选，展示热力图与高频操作，并可导出 Excel。</div>
          </div>
          <div class="actions">
            <el-button type="danger" plain @click="logger.clear()">清空日志</el-button>
            <el-button type="primary" @click="exportExcel">导出 CSV</el-button>
          </div>
        </div>
      </template>

      <el-form :inline="true" label-width="72px" class="filters">
        <el-form-item label="类型">
          <el-select v-model="filters.type" clearable style="width: 160px" placeholder="全部">
            <el-option v-for="o in typeOptions" :key="o.value" :label="o.label" :value="o.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="关键词">
          <el-input v-model="filters.keyword" clearable placeholder="内容/类型" />
        </el-form-item>
        <el-form-item label="操作人">
          <el-input v-model="filters.operator" clearable placeholder="姓名/ID" />
        </el-form-item>
        <el-form-item label="时间">
          <el-date-picker v-model="filters.dateRange" type="datetimerange" range-separator="-" />
        </el-form-item>
      </el-form>
    </el-card>

    <div class="charts">
      <el-card>
        <template #header>高频操作 Top10</template>
        <div ref="chartTopRef" class="chart" />
      </el-card>

      <el-card>
        <template #header>操作频次热力图（周 × 小时）</template>
        <div ref="chartHeatRef" class="chart" />
      </el-card>
    </div>

    <el-card>
      <template #header>
        <div style="display: flex; justify-content: space-between; align-items: center">
          <span>日志明细</span>
          <span style="color: #64748b; font-size: 12px">当前筛选：{{ filtered.length }} 条</span>
        </div>
      </template>

      <el-table :data="filtered.slice(0, 200)" size="small" height="520">
        <el-table-column label="时间" width="170">
          <template #default="{ row }">
            {{ dayjs(row.createdAt).format('YYYY-MM-DD HH:mm:ss') }}
          </template>
        </el-table-column>
        <el-table-column prop="operatorName" label="操作人" width="120" />
        <el-table-column prop="ip" label="IP" width="130" />
        <el-table-column prop="type" label="类型" width="140" />
        <el-table-column prop="content" label="内容" min-width="360" show-overflow-tooltip />
      </el-table>
      <div style="margin-top: 10px; color: #64748b; font-size: 12px">
        仅展示前 200 条（避免长表格渲染卡顿）。
      </div>
    </el-card>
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
  gap: 12px;
}
.title {
  font-weight: 800;
  color: #0f172a;
}
.sub {
  margin-top: 4px;
  font-size: 12px;
  color: #64748b;
}
.actions {
  display: inline-flex;
  gap: 10px;
}
.filters {
  margin-top: 10px;
}
.charts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.chart {
  height: 320px;
}
@media (max-width: 1100px) {
  .charts {
    grid-template-columns: 1fr;
  }
}
</style>
