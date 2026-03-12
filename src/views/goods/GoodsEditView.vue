<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useGoodsStore } from '@/stores/goods'
import { useLoggerStore } from '@/stores/logger'
import GoodsSpecForm from '@/components/goods/GoodsSpecForm.vue'
import UploadImageCropper from '@/components/upload/UploadImageCropper.vue'
import type { GoodsSpecModel } from '@/types/goods-spec'

const route = useRoute()
const router = useRouter()
const goodsStore = useGoodsStore()
const logger = useLoggerStore()

const id = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''))
const isEdit = computed(() => !!id.value)

const categories = computed(() => goodsStore.categories)

const basic = reactive({
  title: '',
  category: '',
  status: 'on' as 'on' | 'off',
})

const spec = ref<GoodsSpecModel>({
  colors: ['红色', '蓝色'],
  sizes: ['S', 'M'],
  skus: [],
})

const images = ref<string[]>([])

function validate() {
  if (!basic.title.trim()) return '请填写商品标题'
  if (!basic.category) return '请选择分类'
  if (spec.value.colors.length === 0 || spec.value.sizes.length === 0)
    return '请至少配置 1 个颜色与 1 个尺码'
  const bad = spec.value.skus.find(
    (s) => s.price == null || s.stock == null || s.stock < 0 || s.price <= 0,
  )
  if (bad) return `规格 ${bad.color}/${bad.size} 的价格/库存未填写或不合法`
  if (images.value.length === 0) return '请至少上传 1 张商品图'
  return null
}

async function onSave() {
  const err = validate()
  if (err) return ElMessage.error(err)
  logger.push(
    isEdit.value ? 'goods:edit' : 'goods:create',
    `${isEdit.value ? '编辑' : '新增'}商品：${basic.title}`,
  )
  ElMessage.success(isEdit.value ? '保存成功（演示）' : '创建成功（演示）')
  await router.push('/goods/list')
}
</script>

<template>
  <el-card>
    <template #header>
      <div style="display: flex; justify-content: space-between; align-items: center">
        <span>{{ isEdit ? `编辑商品：${id}` : '新增商品' }}</span>
        <div style="display: inline-flex; gap: 8px">
          <el-button @click="router.back()">返回</el-button>
          <el-button
            v-permission="isEdit ? 'goods:edit' : 'goods:create'"
            type="primary"
            @click="onSave"
          >
            保存
          </el-button>
        </div>
      </div>
    </template>

    <el-tabs type="border-card">
      <el-tab-pane label="基础信息">
        <el-form label-width="90px" style="max-width: 720px">
          <el-form-item label="商品标题" required>
            <el-input v-model="basic.title" placeholder="例如：夏季纯棉T恤（可多规格）" />
          </el-form-item>
          <el-form-item label="商品分类" required>
            <el-select v-model="basic.category" placeholder="请选择分类" style="width: 220px">
              <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
            </el-select>
          </el-form-item>
          <el-form-item label="上架状态" required>
            <el-radio-group v-model="basic.status">
              <el-radio value="on">上架</el-radio>
              <el-radio value="off">下架</el-radio>
            </el-radio-group>
          </el-form-item>
        </el-form>
      </el-tab-pane>

      <el-tab-pane label="规格库存">
        <GoodsSpecForm v-model="spec" />
      </el-tab-pane>

      <el-tab-pane label="商品图片">
        <UploadImageCropper v-model="images" :limit="8" :chunk-size-mb="5" />
      </el-tab-pane>
    </el-tabs>
  </el-card>
</template>
