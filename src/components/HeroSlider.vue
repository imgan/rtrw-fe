<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { ChevronLeft, ChevronRight } from '@lucide/vue';
import { assetUrl } from '@/services/api';

const props = defineProps({ slides: { type: Array, required: true } });

const INTERVAL = 6000;
const index = ref(0);
let timer = null;
let touchX = null;

const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function stop() {
  clearInterval(timer);
  timer = null;
}
function start() {
  stop();
  if (props.slides.length > 1 && !reducedMotion) timer = setInterval(() => go(index.value + 1, false), INTERVAL);
}
function go(i, restart = true) {
  index.value = (i + props.slides.length) % props.slides.length;
  if (restart) start();
}

const isExternal = (url) => /^https?:\/\//.test(url || '');

function onTouchEnd(e) {
  const dx = e.changedTouches[0].clientX - touchX;
  if (touchX !== null && Math.abs(dx) > 40) go(index.value + (dx < 0 ? 1 : -1));
  touchX = null;
}

onMounted(start);
onBeforeUnmount(stop);
</script>

<template>
  <section
    class="slider"
    aria-roledescription="carousel"
    aria-label="Sorotan lingkungan"
    @mouseenter="stop"
    @mouseleave="start"
    @focusin="stop"
    @focusout="start"
    @touchstart.passive="touchX = $event.touches[0].clientX"
    @touchend="onTouchEnd"
  >
    <div class="slider__track" :style="{ transform: `translateX(-${index * 100}%)` }">
      <div
        v-for="(s, i) in slides"
        :key="s.id"
        class="slide"
        role="group"
        aria-roledescription="slide"
        :aria-label="`${i + 1} dari ${slides.length}`"
        :aria-hidden="i !== index"
        :inert="i !== index"
      >
        <img :src="assetUrl(s.gambar)" :alt="s.judul || ''" :loading="i === 0 ? 'eager' : 'lazy'" />
        <div v-if="s.judul || s.keterangan || s.tautan" class="slide__caption">
          <h2 v-if="s.judul">{{ s.judul }}</h2>
          <p v-if="s.keterangan">{{ s.keterangan }}</p>
          <a
            v-if="s.tautan"
            :href="s.tautan"
            class="btn btn--primary slide__cta"
            v-bind="isExternal(s.tautan) ? { target: '_blank', rel: 'noopener' } : {}"
          >{{ s.teks_tombol || 'Selengkapnya' }}</a>
        </div>
      </div>
    </div>

    <template v-if="slides.length > 1">
      <button class="slider__nav slider__nav--prev" aria-label="Slide sebelumnya" @click="go(index - 1)"><ChevronLeft :size="22" /></button>
      <button class="slider__nav slider__nav--next" aria-label="Slide berikutnya" @click="go(index + 1)"><ChevronRight :size="22" /></button>
      <div class="slider__dots">
        <button
          v-for="(s, i) in slides"
          :key="s.id"
          :class="{ active: i === index }"
          :aria-label="`Tampilkan slide ${i + 1}`"
          :aria-current="i === index"
          @click="go(i)"
        />
      </div>
    </template>
  </section>
</template>

<style scoped>
.slider { position: relative; overflow: hidden; border-radius: var(--radius-lg); background: #0f3d2e; box-shadow: var(--shadow); }
.slider__track { display: flex; transition: transform 0.5s ease; }
.slide { position: relative; flex: 0 0 100%; aspect-ratio: 16 / 5; min-height: 220px; }
.slide img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
.slide__caption {
  position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: flex-end; align-items: flex-start; gap: 8px;
  padding: 32px 72px 44px; color: #fff;
  background: linear-gradient(to top, rgba(15, 23, 42, 0.72), rgba(15, 23, 42, 0.15) 55%, transparent);
}
.slide__caption h2 { font-size: 30px; font-weight: 800; line-height: 1.2; max-width: 720px; text-shadow: 0 1px 8px rgba(0, 0, 0, 0.35); }
.slide__caption p { font-size: 15px; max-width: 620px; line-height: 1.55; opacity: 0.95; }
.slide__cta { margin-top: 6px; height: 40px; }
.slider__nav { position: absolute; top: 50%; transform: translateY(-50%); width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: rgba(255, 255, 255, 0.85); color: var(--text); box-shadow: var(--shadow); }
.slider__nav:hover { background: #fff; }
.slider__nav--prev { left: 16px; }
.slider__nav--next { right: 16px; }
.slider__dots { position: absolute; left: 0; right: 0; bottom: 16px; display: flex; justify-content: center; gap: 8px; }
.slider__dots button { width: 9px; height: 9px; border-radius: 999px; background: rgba(255, 255, 255, 0.55); transition: width 0.2s, background 0.2s; }
.slider__dots button.active { width: 26px; background: #fff; }
@media (prefers-reduced-motion: reduce) { .slider__track { transition: none; } }
@media (max-width: 600px) {
  .slide { aspect-ratio: 4 / 3; }
  .slide__caption { padding: 20px 20px 40px; }
  .slide__caption h2 { font-size: 21px; }
  .slide__caption p { font-size: 13.5px; }
  .slider__nav { display: none; }
}
</style>
