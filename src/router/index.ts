import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '@/views/HomeView.vue'

const router = createRouter({
    history: createWebHistory(import.meta.env.BASE_URL),
    routes: [
        {
            path: '/',
            name: 'home',
            component: HomeView,
        },
        {
            path: '/me',
            name: 'me',
            component: () => import('@/views/MeView.vue'),
        },
        {
            path: '/habit',
            name: 'habit',
            component: () => import('@/views/HabitsView.vue'),
        },
        {
            path: '/palm',
            name: 'palm',
            component: () => import('@/views/PalmView.vue'),
        },
        {
            path: '/regicide',
            name: 'regicide',
            component: () => import('@/views/RegicideView.vue'),
        },
        {
            path: '/sprawl',
            name: 'sprawl',
            component: () => import('@/views/SprawlView.vue'),
        },
        {
            path: '/mintworks',
            name: 'mintworks',
            component: () => import('@/views/MintWorksView.vue'),
        },
        {
            path: '/strong',
            name: 'strong',
            component: () => import('@/views/StrongView.vue'),
        },
        {
            path: '/ironhelm',
            name: 'ironhelm',
            component: () => import('@/views/IronHelmView.vue'),
        },
        {
            path: '/resist',
            name: 'resist',
            component: () => import('@/views/ResistView.vue'),
        },
        {
            path: '/marvel',
            name: 'marvel',
            component: () => import('@/views/MarvelView.vue'),
        },
        {
            path: '/mk',
            name: 'mk',
            component: () => import('@/views/MkView.vue'),
        },
        {
            path: '/:pathMatch(.*)*',
            redirect: '/',
        },
    ],
    scrollBehavior: () => ({ top: 0 }),
})

export default router
