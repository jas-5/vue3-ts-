<script setup lang="ts">
import { useRouter } from 'vue-router'

const router = useRouter()
</script>

<template>
  <div class="wrap">
    <el-result icon="warning" title="页面不存在" sub-title="你访问的页面可能已被移除或暂时不可用。">
      <template #extra>
        <el-button type="primary" @click="router.replace('/')">回到首页</el-button>
      </template>
    </el-result>
  </div>
</template>

<style scoped>
.wrap {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 20px;
}
</style>
