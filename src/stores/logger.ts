import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { OperationLogItem, OperationType } from '@/types/logger'
import { getStorage, setStorage } from '@/utils/storage'
import { useUserStore } from '@/stores/user'

const KEY = 'operationLogs'

/**
 * 操作日志 Store（行为追溯 + 可视化分析数据源）
 *
 * 你需求里的“操作行为不可追溯/分析”主要靠这块实现：
 * - 统一入口 push(type, content)：业务页面只需要在关键动作后调用一次即可
 * - 持久化：写入 localStorage，刷新页面仍保留日志（方便演示与排查）
 * - 上限：最多保留 5000 条，避免 localStorage 过大、渲染过慢
 *
 * 注意：
 * - IP 这里是 mock。真实项目应由后端在写日志时记录（更可信）
 * - 这里是“前端行为日志”，无法覆盖“接口层真正成功/失败”的审计，生产建议由后端做最终落库
 */
function uid() {
  return `log_${Date.now()}_${Math.random().toString(16).slice(2)}`
}

function mockIp() {
  const a = 10
  const b = 10
  const c = Math.floor(Math.random() * 255)
  const d = Math.floor(Math.random() * 255)
  return `${a}.${b}.${c}.${d}`
}

export const useLoggerStore = defineStore('logger', () => {
  // 初始化：从 localStorage 还原日志（没有则空数组）
  const logs = ref<OperationLogItem[]>(getStorage<OperationLogItem[]>(KEY) ?? [])

  const total = computed(() => logs.value.length)

  /**
   * 写入 localStorage（只保留最新 5000 条）
   * - slice(0, 5000)：配合 push 时把新日志放到数组头部，实现“最新在最前”
   */
  function persist() {
    setStorage(KEY, logs.value.slice(0, 5000))
  }

  /**
   * 记录一条日志
   * - type：用枚举字符串保证后续统计维度稳定（Top10/热力图/筛选都靠它）
   * - content：人类可读的描述，建议包含关键对象（如商品 id、标题）
   */
  function push(type: OperationType, content: string) {
    const user = useUserStore()
    const item: OperationLogItem = {
      id: uid(),
      type,
      content,
      operatorId: user.profile?.id ?? 'unknown',
      operatorName: user.profile?.name ?? '未知用户',
      ip: mockIp(),
      createdAt: Date.now(),
    }
    logs.value = [item, ...logs.value].slice(0, 5000)
    persist()
  }

  /**
   * 清空日志（演示用）
   * - 真实后台一般需要二次确认 + 权限校验
   */
  function clear() {
    logs.value = []
    persist()
  }

  return { logs, total, push, clear }
})
