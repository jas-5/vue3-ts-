/// <reference types="vite/client" />

declare module 'nprogress' {
  const NProgress: {
    start: () => void
    done: (force?: boolean) => void
    configure: (options: Record<string, unknown>) => void
  }
  export default NProgress
}

declare module 'vue-cropper' {
  import type { DefineComponent } from 'vue'
  export const VueCropper: DefineComponent<
    Record<string, unknown>,
    Record<string, unknown>,
    unknown
  >
}
