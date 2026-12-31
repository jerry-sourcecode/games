<script setup lang="ts">
import { onMounted, computed, useTemplateRef, shallowRef, reactive } from 'vue';
import gsap from 'gsap';

interface CardItem {
  image: string;
  title: string;
  subtitle: string;
  /** Small chips rendered under the subtitle. */
  tags?: string[];
  /** Status pill on the right of the title, e.g. 已上线 / 测试中. */
  status?: string;
  borderColor?: string;
  gradient?: string;
  /** Absolute http(s) URLs open in a new tab; internal paths are handled by the parent via `select`. */
  url?: string;
  /** Call-to-action label, defaults to 开始游戏. */
  cta?: string;
}

interface GridMotionProps {
  items?: CardItem[];
  className?: string;
  radius?: number;
  damping?: number;
  fadeOut?: number;
  ease?: string;
}

const props = withDefaults(defineProps<GridMotionProps>(), {
  items: () => [],
  className: '',
  radius: 300,
  damping: 0.45,
  fadeOut: 0.6,
  ease: 'power3.out'
});

const emit = defineEmits<{ select: [item: CardItem, index: number] }>();

const rootRef = useTemplateRef<HTMLElement>('rootRef');
const fadeRef = useTemplateRef<HTMLElement>('fadeRef');
const setX = shallowRef<(value: number | string) => void>();
const setY = shallowRef<(value: number | string) => void>();
const pos = reactive({ x: 0, y: 0 });

const demo: CardItem[] = [
  {
    image: 'https://i.pravatar.cc/300?img=8',
    title: 'Alex Rivera',
    subtitle: 'Full Stack Developer',
    tags: ['TypeScript', 'Vue'],
    status: '已上线',
    borderColor: '#4F46E5',
    gradient: 'linear-gradient(145deg,#4F46E5,#000)',
    url: 'https://github.com/'
  },
  {
    image: 'https://i.pravatar.cc/300?img=11',
    title: 'Jordan Chen',
    subtitle: 'DevOps Engineer',
    tags: ['CI/CD', 'K8s'],
    status: '测试中',
    borderColor: '#10B981',
    gradient: 'linear-gradient(210deg,#10B981,#000)',
    url: 'https://linkedin.com/in/'
  },
  {
    image: 'https://i.pravatar.cc/300?img=3',
    title: 'Morgan Blake',
    subtitle: 'UI/UX Designer',
    tags: ['Figma', 'Branding'],
    status: '已上线',
    borderColor: '#F59E0B',
    gradient: 'linear-gradient(165deg,#F59E0B,#000)',
    url: 'https://dribbble.com/'
  }
];

const data = computed(() => (props.items.length ? props.items : demo));

/** #rrggbb → rgba()，用于卡片强调色的柔光底 */
const withAlpha = (hex: string | undefined, alpha: number) => {
  if (!hex) return `rgba(242, 239, 231, ${alpha})`;
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const digits = m?.[1];
  if (!digits) return hex;
  const n = parseInt(digits, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

const cardStyle = (c: CardItem) => ({
  '--mouse-x': '50%',
  '--mouse-y': '50%',
  '--card-border': c.borderColor || 'rgba(242, 239, 231, 0.25)',
  background: `radial-gradient(125% 135% at 0% 0%, ${withAlpha(c.borderColor, 0.17)} 0%, transparent 56%), linear-gradient(180deg, rgba(255, 255, 255, 0.04), rgba(255, 255, 255, 0.012))`
});

onMounted(() => {
  const el = rootRef.value;
  if (!el) return;

  setX.value = gsap.quickSetter(el, '--x', 'px') as (value: number | string) => void;
  setY.value = gsap.quickSetter(el, '--y', 'px') as (value: number | string) => void;
  const { width, height } = el.getBoundingClientRect();
  pos.x = width / 2;
  pos.y = height / 2;
  setX.value?.(pos.x);
  setY.value?.(pos.y);
});

const moveTo = (x: number, y: number) => {
  gsap.to(pos, {
    x,
    y,
    duration: props.damping,
    ease: props.ease,
    onUpdate: () => {
      setX.value?.(pos.x);
      setY.value?.(pos.y);
    },
    overwrite: true
  });
};

const handleMove = (e: PointerEvent) => {
  const r = rootRef.value?.getBoundingClientRect();
  if (!r) return;
  moveTo(e.clientX - r.left, e.clientY - r.top);
  // 静止时保持封面原色；指针进入后才开启「聚光灯」压暗效果
  if (fadeRef.value) {
    gsap.to(fadeRef.value, { opacity: 1, duration: 0.35, overwrite: true });
  }
};

const handleLeave = () => {
  if (fadeRef.value) {
    gsap.to(fadeRef.value, {
      opacity: 0,
      duration: props.fadeOut,
      overwrite: true
    });
  }
};

const handleSelect = (item: CardItem, index: number) => {
  emit('select', item, index);
  if (item.url && /^https?:\/\//i.test(item.url)) {
    window.open(item.url, '_blank', 'noopener,noreferrer');
  }
};

const handleCardMove = (e: MouseEvent) => {
  const c = e.currentTarget as HTMLElement;
  const rect = c.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  c.style.setProperty('--mouse-x', `${x}px`);
  c.style.setProperty('--mouse-y', `${y}px`);
};

const spotlightStyle = {
  backdropFilter: 'grayscale(1) brightness(0.84)',
  WebkitBackdropFilter: 'grayscale(1) brightness(0.84)',
  background: 'rgba(0,0,0,0.001)',
  maskImage:
    'radial-gradient(circle var(--r) at var(--x) var(--y),transparent 0%,transparent 15%,rgba(0,0,0,0.10) 30%,rgba(0,0,0,0.22) 45%,rgba(0,0,0,0.35) 60%,rgba(0,0,0,0.50) 75%,rgba(0,0,0,0.68) 88%,white 100%)',
  WebkitMaskImage:
    'radial-gradient(circle var(--r) at var(--x) var(--y),transparent 0%,transparent 15%,rgba(0,0,0,0.10) 30%,rgba(0,0,0,0.22) 45%,rgba(0,0,0,0.35) 60%,rgba(0,0,0,0.50) 75%,rgba(0,0,0,0.68) 88%,white 100%)'
};

const fadeStyle = {
  ...spotlightStyle,
  maskImage:
    'radial-gradient(circle var(--r) at var(--x) var(--y),white 0%,white 15%,rgba(255,255,255,0.90) 30%,rgba(255,255,255,0.78) 45%,rgba(255,255,255,0.65) 60%,rgba(255,255,255,0.50) 75%,rgba(255,255,255,0.32) 88%,transparent 100%)',
  WebkitMaskImage:
    'radial-gradient(circle var(--r) at var(--x) var(--y),white 0%,white 15%,rgba(255,255,255,0.90) 30%,rgba(255,255,255,0.78) 45%,rgba(255,255,255,0.65) 60%,rgba(255,255,255,0.50) 75%,rgba(255,255,255,0.32) 88%,transparent 100%)',
  opacity: 0
};
</script>

<template>
  <div
    ref="rootRef"
    class="relative grid h-full w-full grid-cols-1 content-start gap-4 md:grid-cols-2"
    :class="className"
    :style="{
      '--r': `${props.radius}px`,
      '--x': '50%',
      '--y': '50%'
    }"
    @pointermove="handleMove"
    @pointerleave="handleLeave"
  >
    <article
      v-for="(c, i) in data"
      :key="`${c.title}-${i}`"
      class="card rise-in group relative flex min-w-0 items-stretch overflow-hidden rounded-[24px] border border-line p-3 transition-[transform,border-color,box-shadow] duration-[450ms] ease-[cubic-bezier(0.32,0.72,0,1)] hover:border-[var(--card-border)] focus-visible:ring-2 focus-visible:ring-brass-300/60 focus-visible:outline-none"
      :class="
        c.url
          ? 'cursor-pointer hover:-translate-y-1 hover:shadow-[0_34px_70px_-36px_var(--card-border)]'
          : 'cursor-default'
      "
      :style="{ ...cardStyle(c), animationDelay: `${0.12 + i * 0.06}s` }"
      :tabindex="c.url ? 0 : -1"
      :role="c.url ? 'link' : undefined"
      @mousemove="handleCardMove"
      @click="handleSelect(c, i)"
      @keydown.enter.prevent="handleSelect(c, i)"
      @keydown.space.prevent="handleSelect(c, i)"
    >
      <!-- 左侧强调脊：跟随游戏主题色 -->
      <span
        class="pointer-events-none absolute inset-y-7 left-0 z-10 w-px opacity-70 transition-opacity duration-300 group-hover:opacity-100"
        :style="{ background: `linear-gradient(180deg, transparent, ${c.borderColor || 'rgba(242,239,231,0.4)'}, transparent)` }"
        aria-hidden="true"
      />
      <!-- 顶部高光发丝边：悬停时透出主题色 -->
      <span
        class="pointer-events-none absolute inset-x-8 top-0 z-10 h-px opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        :style="{ background: `linear-gradient(90deg, transparent, ${withAlpha(c.borderColor, 0.9)}, transparent)` }"
        aria-hidden="true"
      />

      <!-- 鼠标跟随的暖色光斑 -->
      <div
        class="pointer-events-none absolute inset-0 z-20 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        :style="{
          background:
            'radial-gradient(420px circle at var(--mouse-x) var(--mouse-y), rgba(255, 244, 214, 0.10), transparent 70%)'
        }"
      />

      <!-- 封面：角标叠层 + 主题色氛围光 + 悬停播放徽标 -->
      <div class="relative z-10 w-[100px] shrink-0 self-center sm:w-[118px] md:w-[132px]">
        <div
          class="pointer-events-none absolute -inset-2 rounded-[26px] opacity-0 blur-xl transition-opacity duration-500 group-hover:opacity-80"
          :style="{ background: withAlpha(c.borderColor, 0.4) }"
          aria-hidden="true"
        />
        <div class="relative overflow-hidden rounded-[17px] border border-white/15 bg-ink-950 shadow-[0_22px_42px_-24px_rgba(0,0,0,0.95)]">
          <img
            :src="c.image"
            :alt="c.title"
            loading="lazy"
            class="block aspect-square w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:scale-[1.07]"
          />
          <span
            class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-white/15"
            aria-hidden="true"
          />
          <span
            v-if="c.url"
            class="pointer-events-none absolute inset-0 grid place-items-center bg-ink-950/35 opacity-0 backdrop-blur-[1.5px] transition-opacity duration-300 group-hover:opacity-100"
            aria-hidden="true"
          >
            <span
              class="grid h-10 w-10 translate-y-1.5 place-items-center rounded-full border border-white/25 bg-ink-950/75 text-bone shadow-[0_12px_26px_-10px_rgba(0,0,0,0.85)] transition-transform duration-300 group-hover:translate-y-0"
            >
              <svg viewBox="0 0 24 24" class="ml-0.5 h-4 w-4" fill="currentColor">
                <path d="M8 5.2v13.6L19 12z" />
              </svg>
            </span>
          </span>
        </div>
      </div>

      <div class="relative z-10 flex min-w-0 flex-1 flex-col justify-center gap-2 py-2 pr-1.5 pl-4 sm:pl-5">
        <div class="flex items-start justify-between gap-2">
          <h3
            class="m-0 truncate font-display text-[calc(1.12rem*var(--ui-fs))] leading-6 font-semibold tracking-[-0.01em] text-bone transition-colors duration-300 group-hover:text-brass-100"
          >
            {{ c.title }}
          </h3>
          <span
            class="mt-0.5 shrink-0 rounded-md border border-white/[0.06] bg-white/[0.02] px-1.5 py-0.5 font-mono text-[calc(10px*var(--ui-small-fs))] leading-none tracking-[0.12em] text-bone/30 tabular-nums transition-colors duration-300 group-hover:border-[var(--card-border)] group-hover:text-bone/65"
          >
            {{ String(i + 1).padStart(2, '0') }}
          </span>
        </div>

        <p class="m-0 line-clamp-2 text-[calc(13px*var(--ui-small-fs))] leading-[1.65] text-bone/50">
          {{ c.subtitle }}
        </p>

        <div v-if="c.tags?.length" class="mt-0.5 flex flex-wrap gap-1.5">
          <span
            v-for="tag in c.tags"
            :key="tag"
            class="rounded-full border border-line bg-white/[0.02] px-2 py-0.5 font-mono text-[calc(10px*var(--ui-small-fs))] leading-4 tracking-[0.04em] text-bone/45"
          >
            # {{ tag }}
          </span>
        </div>

        <div v-if="c.cta || c.url" class="mt-2.5 flex items-center justify-between gap-2">
          <span
            v-if="c.status"
            class="inline-flex items-center gap-1.5 rounded-full border px-2 py-[3px] text-[calc(10.5px*var(--ui-small-fs))] leading-4"
            :style="{
              borderColor: withAlpha(c.borderColor, 0.3),
              backgroundColor: withAlpha(c.borderColor, 0.09),
              color: withAlpha(c.borderColor, 0.92)
            }"
          >
            <span class="h-1 w-1 rounded-full" :style="{ background: c.borderColor || '#dcb56b' }" />
            {{ c.status }}
          </span>
          <span v-else />
          <span
            class="card-cta inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[calc(12px*var(--ui-small-fs))] leading-5 font-medium transition-[background-color,border-color,color] duration-300"
            :style="{
              '--cta': c.borderColor || '#eed08f',
              '--cta-border': withAlpha(c.borderColor, 0.32),
              '--cta-tint': withAlpha(c.borderColor, 0.09)
            }"
          >
            {{ c.cta || '开始游戏' }}
            <span aria-hidden="true" class="transition-transform duration-300 group-hover:translate-x-0.5">→</span>
          </span>
        </div>
      </div>
    </article>

    <div class="chroma-spotlight pointer-events-none absolute inset-0 z-30" :style="spotlightStyle" />
    <div
      ref="fadeRef"
      class="chroma-fade pointer-events-none absolute inset-0 z-40 transition-opacity duration-[250ms]"
      :style="fadeStyle"
    />
  </div>
</template>

<style scoped>
/* 行动胶囊：静止时主题色描边浅染，悬停整卡时填满主题色 */
.card-cta {
    border-color: var(--cta-border);
    background-color: var(--cta-tint);
    color: var(--cta);
}

.card:hover .card-cta,
.card:focus-visible .card-cta {
    border-color: transparent;
    background-color: var(--cta);
    color: #14110a;
}

/* No pointer, no spotlight: keep the cards in full color on touch-only devices. */
@media (hover: none) {
  .chroma-spotlight,
  .chroma-fade {
    display: none;
  }
}
</style>
