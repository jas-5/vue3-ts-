<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useUserStore } from '@/stores/user'
import { useLoggerStore } from '@/stores/logger'

const router = useRouter()
const route = useRoute()
const user = useUserStore()
const logger = useLoggerStore()

const loading = ref(false)
const formRef = ref()

const form = reactive({
  username: 'admin',
  password: '123456',
})

async function onSubmit() {
  try {
    loading.value = true
    await user.login({ username: form.username.trim(), password: form.password })
    logger.push('login', '登录系统')
    ElMessage.success('登录成功')
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
    await router.replace(redirect)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="page">
    <div class="card">
      <div class="title">商品精细化管理后台</div>
      <div class="sub">演示账号：admin（管理员） / op（运营）。密码任意。</div>

      <el-form ref="formRef" :model="form" label-width="70px" @keyup.enter="onSubmit">
        <el-form-item label="账号" prop="username" required>
          <el-input v-model="form.username" placeholder="admin / op" />
        </el-form-item>
        <el-form-item label="密码" prop="password" required>
          <el-input v-model="form.password" type="password" show-password />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="onSubmit">登录</el-button>
        </el-form-item>
      </el-form>
    </div>
  </div>
</template>

<style scoped>
.page {
  min-height: 100vh;
  display: grid;
  place-items: center;
  background:
    radial-gradient(1000px 600px at 20% 20%, rgba(99, 102, 241, 0.25), transparent 60%),
    radial-gradient(900px 500px at 80% 60%, rgba(16, 185, 129, 0.18), transparent 55%), #0b1020;
  padding: 24px;
}
.card {
  width: min(420px, 100%);
  background: rgba(255, 255, 255, 0.95);
  border-radius: 16px;
  padding: 22px 22px 10px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.35);
  border: 1px solid rgba(255, 255, 255, 0.3);
}
.title {
  font-weight: 700;
  font-size: 18px;
  color: #0f172a;
  margin-bottom: 6px;
}
.sub {
  font-size: 12px;
  color: #475569;
  margin-bottom: 14px;
}
</style>
