import './style.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import router from './router'
import { clearHoverPreview, vHoverPreview } from './utils/hoverPreview'

const pinia = createPinia()
pinia.use(piniaPluginPersistedstate)
const app = createApp(App)

app.use(pinia)
app.use(router)
app.directive('hover-preview', vHoverPreview)
router.afterEach(() => clearHoverPreview())
app.mount('#app')