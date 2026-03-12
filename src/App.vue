<script setup lang="ts">
import { RouterView, useRoute } from 'vue-router'
import { computed } from 'vue'

const route = useRoute()
const shouldKeepAlive = computed(() => Boolean(route.meta?.keepAlive))
</script>

<template>
  <RouterView v-slot="{ Component }">
    <KeepAlive v-if="shouldKeepAlive">
      <component :is="Component" />
    </KeepAlive>
    <component :is="Component" v-else />
  </RouterView>
</template>
