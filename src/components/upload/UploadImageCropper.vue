<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { VueCropper } from 'vue-cropper'
import 'vue-cropper/next/dist/index.css'

/**
 * UploadImageCropper（核心差异化：裁剪 + 分片上传 + 并发控制 + 自动重试）
 *
 * 对应需求痛点：
 * - 大图单次上传易超时/失败：改为分片上传，提高成功率
 * - 商品图标准化（尺寸/比例）：上传前裁剪，减少后端/运营返工
 *
 * 流程说明：
 * 1) 选择本地图片 -> 打开裁剪弹窗（vue-cropper）
 * 2) 点击确认 -> 获取裁剪后的 Blob
 * 3) 按 chunkSizeMB 切片 -> 并发上传分片（最多 4 个并发）
 * 4) 所有分片成功 -> 通知后端合并（本项目用 mock）-> 返回最终 URL
 * 5) URL 回填到 v-model 图片列表（并受 limit 限制）
 *
 * 真实项目替换点：
 * - mockUploadChunk / mockMergeAndGetUrl：替换为你的真实上传接口
 * - 断点续传：可加入分片 hash、已上传分片列表缓存等
 */
type CropperOptions = {
  fixed?: boolean
  fixedNumber?: [number, number]
  autoCropWidth?: number
  autoCropHeight?: number
}

const props = withDefaults(
  defineProps<{
    modelValue: string[]
    limit?: number
    chunkSizeMB?: number
    cropper?: CropperOptions
  }>(),
  {
    limit: 8,
    chunkSizeMB: 5,
    cropper: () => ({ fixed: true, fixedNumber: [1, 1], autoCropWidth: 800, autoCropHeight: 800 }),
  },
)

const emit = defineEmits<{
  (e: 'update:modelValue', v: string[]): void
}>()

const dialogVisible = ref(false)
const previewUrl = ref<string>('')
const cropperRef = ref<InstanceType<typeof VueCropper> | null>(null)
const uploading = ref(false)

// 达到 limit 后隐藏“新增”入口，避免用户继续选择文件
const canAdd = computed(() => props.modelValue.length < props.limit)

function onPickFile(ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!file.type.startsWith('image/')) return ElMessage.error('请选择图片文件')
  // 用 ObjectURL 预览：无需读取为 base64，更省内存；用完后浏览器会自动回收（也可自行 revoke）
  previewUrl.value = URL.createObjectURL(file)
  dialogVisible.value = true
}

function removeAt(i: number) {
  const next = props.modelValue.slice()
  next.splice(i, 1)
  emit('update:modelValue', next)
}

function sliceIntoChunks(blob: Blob, chunkSize: number) {
  // Blob.slice 是浏览器原生 API：不会复制整份数据，而是创建“指向同一块底层数据”的视图
  const chunks: Blob[] = []
  let offset = 0
  while (offset < blob.size) {
    chunks.push(blob.slice(offset, offset + chunkSize))
    offset += chunkSize
  }
  return chunks
}

async function retry<T>(fn: () => Promise<T>, times = 2) {
  // 失败重试：用于网络抖动场景（尤其是上传分片）
  let lastErr: unknown
  for (let i = 0; i <= times; i++) {
    try {
      return await fn()
    } catch (e) {
      lastErr = e
      await new Promise((r) => setTimeout(r, 180 * (i + 1)))
    }
  }
  throw lastErr
}

async function mockUploadChunk() {
  // 真实项目：POST /upload/chunk，参数通常包含 fileId、chunkIndex、chunkBlob 等
  // 真实项目：这里调用 Axios 上传分片，返回分片 etag / url 等
  await new Promise((r) => setTimeout(r, 60))
  return true
}

async function mockMergeAndGetUrl(fileBlob: Blob) {
  // 真实项目：POST /upload/merge，返回最终文件 URL（CDN/对象存储地址）
  // 真实项目：合并分片后由服务端返回可访问 URL
  await new Promise((r) => setTimeout(r, 120))
  return URL.createObjectURL(fileBlob)
}

async function uploadWithChunks(fileBlob: Blob) {
  const chunkSize = props.chunkSizeMB * 1024 * 1024
  const chunks = sliceIntoChunks(fileBlob, chunkSize)

  // 并发控制：最多 4 个分片并发
  const concurrency = 4
  let cursor = 0

  async function worker() {
    // worker 通过共享 cursor 领取任务：每次拿一个分片上传，直到全部完成
    while (cursor < chunks.length) {
      const idx = cursor++
      const chunk = chunks[idx]!
      void chunk
      void idx
      await retry(() => mockUploadChunk(), 2)
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, chunks.length) }, () => worker()))
  return await mockMergeAndGetUrl(fileBlob)
}

async function onConfirmCrop() {
  if (!cropperRef.value) return
  uploading.value = true
  try {
    const blob: Blob = await new Promise((resolve, reject) => {
      /**
       * vue-cropper 的 TS 类型不完整，这里做了“运行时能力检测”：
       * - 如果没有 getCropBlob，就认为当前版本 API 不匹配，直接报错
       * - 真实项目建议补齐类型声明，或封装适配层
       */
      const cropper = cropperRef.value as unknown as {
        getCropBlob?: (cb: (b: Blob) => void) => void
      }
      if (!cropper.getCropBlob) return reject(new Error('cropper api not found'))
      cropper.getCropBlob((b: Blob) => resolve(b))
      setTimeout(() => reject(new Error('crop timeout')), 8000)
    })

    const url = await uploadWithChunks(blob)
    // 回填到图片列表，同时限制数量，避免超过 limit
    emit('update:modelValue', [...props.modelValue, url].slice(0, props.limit))
    ElMessage.success('上传成功')
    dialogVisible.value = false
  } catch (e) {
    console.error(e)
    ElMessage.error('上传失败（已自动重试）')
  } finally {
    uploading.value = false
  }
}
</script>

<template>
  <div class="wrap">
    <div class="grid">
      <div v-for="(url, i) in modelValue" :key="url + i" class="img">
        <img :src="url" alt="" />
        <div class="mask">
          <el-button size="small" type="danger" plain @click="removeAt(i)">删除</el-button>
        </div>
      </div>

      <label v-if="canAdd" class="add">
        <input type="file" accept="image/*" @change="onPickFile" />
        <div class="add__inner">
          <div class="plus">+</div>
          <div class="txt">裁剪 / 分片上传</div>
          <div class="tip">单片 {{ chunkSizeMB }}MB，失败重试 2 次</div>
        </div>
      </label>
    </div>

    <el-dialog v-model="dialogVisible" title="裁剪图片" width="920px">
      <div class="crop">
        <VueCropper
          ref="cropperRef"
          :img="previewUrl"
          :auto-crop="true"
          :fixed="cropper.fixed"
          :fixed-number="cropper.fixedNumber"
          :auto-crop-width="cropper.autoCropWidth"
          :auto-crop-height="cropper.autoCropHeight"
        />
      </div>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="uploading" @click="onConfirmCrop">确认上传</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 12px;
}
.img,
.add {
  position: relative;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid #eef0f4;
  background: #fff;
  aspect-ratio: 1 / 1;
}
.img img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.mask {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(15, 23, 42, 0.45);
  opacity: 0;
  transition: 0.18s ease;
}
.img:hover .mask {
  opacity: 1;
}
.add {
  cursor: pointer;
  display: grid;
  place-items: center;
  border-style: dashed;
}
.add input {
  display: none;
}
.add__inner {
  text-align: center;
  color: #334155;
}
.plus {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  margin: 0 auto 8px;
  display: grid;
  place-items: center;
  background: rgba(99, 102, 241, 0.12);
  color: #4f46e5;
  font-weight: 800;
  font-size: 20px;
}
.txt {
  font-weight: 600;
}
.tip {
  margin-top: 4px;
  font-size: 12px;
  color: #64748b;
}
.crop {
  height: 520px;
}
</style>
